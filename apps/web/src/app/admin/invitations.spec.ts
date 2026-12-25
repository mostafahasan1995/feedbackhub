import { RealApp, textOf } from '../../testing/real-app';
import { Invitation } from './invitation-store';

const LIST = 'GET /api/admin/invitations';
const ADD = 'POST /api/admin/invitations';

const invitation = (own: Partial<Invitation> = {}): Invitation => ({
  id: 'i1',
  email: 'carol@example.com',
  createdAt: '2026-12-01T10:00:00.000Z',
  acceptedAt: null,
  ...own,
});

describe('Invitations', () => {
  let app: RealApp;

  async function open(all = [invitation()]) {
    app = await RealApp.open('/admin/invitations', { roles: ['user', 'admin'] });
    await app.answer(LIST, all);
  }
  const addresses = () => app.texts('.tx .mail');
  const field = () => app.find<HTMLInputElement>('#invite-email')!;
  const problem = () => textOf(app.find('#invite-email-error'));

  it('lists them with what became of them, as plain text', async () => {
    const acceptedAt = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    await open([
      invitation({ email: '{{name}}@example.com' }),
      invitation({ id: 'i2', email: 'dave@example.com', acceptedAt }),
    ]);
    expect(addresses()).toEqual(['{{name}}@example.com', 'dave@example.com']);
    expect(app.texts('.tx .n')).toEqual(['Not used yet', 'Registered 2 days ago']);
    expect(app.control('Remove the invitation for {{name}}@example.com')).toBeTruthy();
    expect(app.control('Invitations', '.tabs').getAttribute('aria-current')).toBe('page');
  });

  it('has a loading, an empty and an error state', async () => {
    app = await RealApp.open('/admin/invitations', { roles: ['user', 'admin'] });
    expect(app.all('.sk').length).toBeGreaterThan(0);
    await app.fail(LIST, 500);
    expect(app.toasts).toEqual([]);
    await app.press('Try again');
    await app.answer(LIST, []);
    expect(app.texts('.fields > p')).toEqual(['Nobody is invited yet.']);
  });

  it('is only for admins', async () => {
    app = await RealApp.open('/admin/invitations');
    expect(textOf(app.find('h1'))).toBe('Page not found');
    await app.expectNoCall();
  });

  it('brings its tab into sight on a narrow screen', async () => {
    const seen: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      seen.push(textOf(this as HTMLElement));
    };
    await open();
    expect(seen).toEqual(['Invitations']);
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });

  describe('add', () => {
    it('sends one call for two presses, shows it first and empties the field', async () => {
      await open();
      await app.fill('#invite-email', ' Dave@Example.com ');
      app.control('Invite').click();
      app.control('Invite').click();
      const added = invitation({ id: 'i2', email: 'dave@example.com' });
      const { request } = await app.answer(ADD, added, 201);
      expect(request.body).toEqual({ email: 'Dave@Example.com' });
      expect(addresses()).toEqual(['dave@example.com', 'carol@example.com']);
      expect(field().value).toBe('');
      expect(app.toasts).toEqual(['Invitation added']);
      await app.expectNoCall();
    });

    it('keeps the next address when it is written meanwhile', async () => {
      await open();
      await app.fill('#invite-email', 'dave@example.com');
      await app.press('Invite');
      await app.fill('#invite-email', 'erin@example.com');
      await app.answer(ADD, invitation({ id: 'i2', email: 'dave@example.com' }), 201);
      expect(field().value).toBe('erin@example.com');
    });

    it.each(['', 'dave', 'dave@', 'dave@example', 'a@b.c d@e.f'])(
      'refuses "%s" without a call',
      async (text) => {
        await open();
        await app.fill('#invite-email', text);
        await app.press('Invite');
        expect(problem()).toBe('Write one email address, for example name@company.com.');
        expect(field().getAttribute('aria-invalid')).toBe('true');
        expect(document.activeElement).toBe(field());
        await app.expectNoCall();
        await app.fill('#invite-email', 'dave@example.com');
        expect(problem()).toBe('');
      },
    );

    it.each([
      [409, 'already_invited', {}, 'This address is already invited.'],
      [
        400,
        'validation_failed',
        { email: 'In English.' },
        'Write one email address, for example name@company.com.',
      ],
    ])('says why the API refuses it: %i', async (status, code, fields, text) => {
      await open();
      await app.fill('#invite-email', 'carol@example.com');
      await app.press('Invite');
      await app.fail(ADD, status, code, fields as Record<string, string>);
      expect(problem()).toBe(text);
      expect(app.toasts).toEqual([]);
      expect(field().value).toBe('carol@example.com');
      expect(document.activeElement).toBe(field());
    });

    it('keeps the text when the call fails', async () => {
      await open();
      await app.fill('#invite-email', 'dave@example.com');
      await app.press('Invite');
      await app.fail(ADD, 500);
      expect(field().value).toBe('dave@example.com');
      expect(app.toasts).toEqual(['Something went wrong on our side. Try again in a moment.']);
      await app.press('Invite');
      await app.answer(ADD, invitation({ id: 'i2', email: 'dave@example.com' }), 201);
      expect(addresses()).toHaveLength(2);
    });
  });

  describe('remove', () => {
    const REMOVE = 'DELETE /api/admin/invitations/i1';
    const NAME = 'Remove the invitation for carol@example.com';
    const dialog = () => app.find<HTMLDialogElement>('app-confirm dialog')!;

    it('asks first, then removes once', async () => {
      await open([invitation(), invitation({ id: 'i2', email: 'dave@example.com' })]);
      await app.press(NAME);
      await app.expectNoCall();
      app.control('Remove invitation', 'dialog').click();
      app.control('Remove invitation', 'dialog').click();
      expect(app.escape()).toBe(true);
      await app.answer(REMOVE, null, 204);
      expect(dialog().open).toBe(false);
      expect(addresses()).toEqual(['dave@example.com']);
      expect(app.toasts).toEqual(['Invitation removed']);
      expect(app.focused).not.toBe('nothing');
      await app.expectNoCall();
    });

    it.each([
      [404, 0],
      [500, 1],
    ])('closes the question after a %i', async (status, left) => {
      await open();
      await app.press(NAME);
      await app.press('Remove invitation', 'dialog');
      await app.fail(REMOVE, status);
      expect(dialog().open).toBe(false);
      expect(addresses()).toHaveLength(left);
      expect(app.toasts).toHaveLength(1);
    });
  });
});
