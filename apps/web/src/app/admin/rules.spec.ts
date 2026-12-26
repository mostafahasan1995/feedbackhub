import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { bootstrapData } from '../../testing/bootstrap-data';
import { RealApp, textOf } from '../../testing/real-app';
import { appSettings } from '../../testing/settings';

const GET = 'GET /api/admin/settings';
const PATCH = 'PATCH /api/admin/settings';
const BOOTSTRAP = 'GET /api/bootstrap';

describe('Rules and features', () => {
  let app: RealApp;

  async function open(settings: Record<string, unknown> = {}) {
    app = await RealApp.open('/admin/settings', { roles: ['admin'] });
    await app.answer(GET, appSettings(settings));
  }
  const input = (id: string) => app.find<HTMLInputElement>(`#${id}`)!;
  const click = async (id: string) => {
    input(id).focus();
    input(id).click();
    await app.settled();
  };
  /** Answers the save, and the question of the app for its own new values. */
  async function saved(settings: Record<string, unknown>, bootstrap: object = bootstrapData()) {
    const { request } = await app.answer(PATCH, appSettings(settings));
    await app.answer(BOOTSTRAP, bootstrap);
    return request.body;
  }
  const errorOf = (id: string) => textOf(app.find(`#${id}-error`));

  it('opens from the header, and says where the admin is', async () => {
    app = await RealApp.open('/', { roles: ['admin'] });
    await app.answer('GET /api/requests', { items: [], page: 1, pageSize: 10, total: 0 });
    await app.press('Admin', 'header');
    await app.press('Rules and features', '.tabs');
    expect(app.router.url).toBe('/admin/settings');
    await app.answer(GET, appSettings());
    expect(app.focused).toBe('Admin');
    expect(app.control('Admin', 'header').getAttribute('aria-current')).toBe('page');
    expect(app.control('Rules and features', '.tabs').getAttribute('aria-current')).toBe('page');
    await vi.waitFor(() =>
      expect(TestBed.inject(Title).getTitle()).toBe('Rules and features · FeedbackHub'),
    );
  });

  it('is not there for a user, and neither is the link', async () => {
    app = await RealApp.open('/admin/settings');
    expect(textOf(app.find('h1'))).toBe('Page not found');
    expect(app.texts('header nav a')).toEqual(['Board']);
    await app.expectNoCall();
  });

  it('shows what is loading, then the values', async () => {
    app = await RealApp.open('/admin/settings', { roles: ['admin'] });
    expect(textOf(app.find('main [role="status"]'))).toBe('Loading the settings');
    expect(app.find('.set')).toBeNull();
    await app.answer(
      GET,
      appSettings({
        'registration.policy': 'domain_restricted',
        'registration.allowedDomains': ['acme.example', 'other.example'],
        'comments.requireApproval': true,
        'submissions.maxPerDay': 5,
        'features.similarRequests': false,
        'ui.theme': 'dark',
        'list.sort': 'top',
        'list.status': 's1',
        'list.category': 'c1',
      }),
    );
    expect(input('policy-open').checked).toBe(false);
    expect(input('policy-domain_restricted').checked).toBe(true);
    expect(input('domains').value).toBe('acme.example, other.example');
    expect(input('approval').checked).toBe(true);
    expect(input('limit').value).toBe('5');
    expect(input('similar').checked).toBe(false);
    expect(
      ['sort', 'status', 'category', 'theme', 'language'].map((id) => input(id).value),
    ).toEqual(['top', 's1', 'c1', 'dark', 'en']);
  });

  it('says when the settings did not load, and tries again', async () => {
    app = await RealApp.open('/admin/settings', { roles: ['admin'] });
    await app.fail(GET, 500);
    expect(app.texts('main .state h2')).toEqual(['The settings did not load']);
    expect(app.toasts).toEqual([]);
    await app.press('Try again');
    await app.answer(GET, appSettings());
    expect(app.find('.set')).not.toBeNull();
    expect(app.focused).toBe('Admin');
  });

  it('says the built-in names of the list defaults in Arabic on the Arabic page', async () => {
    await open();
    await app.speak('ar');
    expect(app.texts('#status option')).toEqual(['كل الحالات', '\u2068جديد\u2069']);
    expect(app.texts('#category option')).toEqual(['كل الفئات', '\u2068خطأ\u2069']);
  });

  it('offers a way back when the start of the app failed', async () => {
    app = await RealApp.open('/admin/settings', { roles: ['admin'], bootstrapStatus: 500 });
    await app.answer(GET, appSettings());
    await app.press('Try again');
    await app.answer(BOOTSTRAP, bootstrapData());
    expect(app.texts('#status option')).toEqual(['Any status', '\u2068New\u2069']);
  });

  it.each<[string, string, string, unknown]>([
    ['sort', 'top', 'list.sort', 'top'],
    ['status', 's1', 'list.status', 's1'],
    ['category', 'c1', 'list.category', 'c1'],
    ['theme', 'dark', 'ui.theme', 'dark'],
    ['limit', '25', 'submissions.maxPerDay', 25],
  ])('saves %s = %s at once, and only that', async (id, text, key, value) => {
    await open();
    await app.fill(`#${id}`, text, 'change');
    expect(await saved({ [key]: value })).toEqual({ [key]: value });
    expect(input(id).value).toBe(text);
    expect(app.toasts).toEqual(['Saved']);
  });

  it.each<[string, string, boolean]>([
    ['approval', 'comments.requireApproval', true],
    ['similar', 'features.similarRequests', false],
  ])('saves the switch %s at once, and only that', async (id, key, value) => {
    await open();
    await click(id);
    expect(await saved({ [key]: value })).toEqual({ [key]: value });
    expect(input(id).checked).toBe(value);
    expect(document.activeElement).toBe(input(id));
  });

  it('goes back to "Any status" with null', async () => {
    await open({ 'list.status': 's1', 'list.category': 'c1' });
    await app.fill('#status', '', 'change');
    expect(await saved({ 'list.category': 'c1' })).toEqual({ 'list.status': null });
    await app.fill('#category', '', 'change');
    expect(await saved({})).toEqual({ 'list.category': null });
  });

  it('gives the new defaults to the app without a reload', async () => {
    await open();
    expect(document.documentElement.dataset['mode']).toBeUndefined();
    await app.fill('#theme', 'dark', 'change');
    await saved({ 'ui.theme': 'dark' }, bootstrapData({ 'ui.theme': 'dark' }));
    expect(document.documentElement.dataset['mode']).toBe('dark');
    // The page is the same one, not a new one.
    expect(input('theme').value).toBe('dark');
  });

  it('stays as it is when the app cannot get its new values', async () => {
    await open();
    await click('approval');
    await app.answer(PATCH, appSettings({ 'comments.requireApproval': true }));
    await app.fail(BOOTSTRAP, 500);
    expect(input('approval').checked).toBe(true);
    expect(app.toasts).toEqual(['Saved']);
  });

  it('puts a control back when the call fails, and says why', async () => {
    await open();
    await click('approval');
    expect(input('approval').checked).toBe(true);
    await app.fail(PATCH, 500);
    expect(input('approval').checked).toBe(false);
    await app.fill('#sort', 'top', 'change');
    await app.fail(PATCH, 0);
    expect(input('sort').value).toBe('new');
    expect(app.toasts).toEqual([
      'Something went wrong on our side. Try again in a moment.',
      'No connection. Check your network and try again.',
    ]);
    // A status that was retired meanwhile: the API refuses the field.
    await app.fill('#status', 's1', 'change');
    await app.fail(PATCH, 400, 'validation_failed', {
      'list.status': 'must be one that is in use',
    });
    expect(input('status').value).toBe('');
    expect(app.toasts).toContain('That did not work. Try again.');
    await app.expectNoCall();
  });

  it('sends one change after the other, and an answer does not undo the next one', async () => {
    await open();
    await click('approval');
    await click('similar');
    await click('approval');
    const first = await app.answer(PATCH, appSettings({ 'comments.requireApproval': true }));
    expect(first.request.body).toEqual({ 'comments.requireApproval': true });
    expect([input('approval').checked, input('similar').checked]).toEqual([false, false]);
    const both = { 'comments.requireApproval': true, 'features.similarRequests': false };
    await app.answer(PATCH, appSettings(both));
    expect(input('approval').checked).toBe(false);
    const last = await app.answer(PATCH, appSettings({ 'features.similarRequests': false }));
    expect(last.request.body).toEqual({ 'comments.requireApproval': false });
    expect([input('approval').checked, input('similar').checked]).toEqual([false, false]);
    // Three saves, but the app waits only for its newest values.
    const refreshes = app.backend.match('/api/bootstrap');
    expect(refreshes.map(({ cancelled }) => cancelled)).toEqual([true, true, false]);
  });

  describe('the limit', () => {
    it.each(['', '0', '51', '2.5', '-3'])('does not send "%s", and says why', async (text) => {
      await open();
      input('limit').focus();
      await app.fill('#limit', text, 'change');
      expect(errorOf('limit')).toBe('Use a whole number from 1 to 50.');
      expect(input('limit').getAttribute('aria-invalid')).toBe('true');
      expect(input('limit').getAttribute('aria-describedby')).toContain('limit-error');
      await app.expectNoCall();
      await app.fill('#limit', '7', 'change');
      expect(errorOf('limit')).toBe('');
      expect(input('limit').hasAttribute('aria-invalid')).toBe(false);
      expect(await saved({ 'submissions.maxPerDay': 7 })).toEqual({ 'submissions.maxPerDay': 7 });
    });

    it('refuses text that is no number', async () => {
      await open();
      await app.fillWithNoNumber('#limit');
      expect(errorOf('limit')).toBe('Use a whole number from 1 to 50.');
      await app.expectNoCall();
    });

    it('keeps what was written when the call fails, and Enter sends it again', async () => {
      await open();
      await app.fill('#limit', '7', 'change');
      await app.fail(PATCH, 500);
      expect(input('limit').value).toBe('7');
      expect(errorOf('limit')).toBe('Not saved yet. Press Enter to try again.');
      input('limit').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await app.settled();
      expect(errorOf('limit')).toBe('');
      await saved({ 'submissions.maxPerDay': 7 });
      expect(input('limit').value).toBe('7');
    });

    it('leaves the field alone while the user goes on writing', async () => {
      await open();
      await app.fill('#limit', '7', 'change');
      await app.fill('#limit', '8', 'change');
      // Not left yet, so the app does not know it.
      await app.fill('#limit', '89');
      await saved({ 'submissions.maxPerDay': 7 });
      expect(input('limit').value).toBe('89');
      await saved({ 'submissions.maxPerDay': 8 });
      expect(input('limit').value).toBe('89');
    });

    it('forgets a failure when the next change is saved', async () => {
      await open();
      await app.fill('#limit', '7', 'change');
      await app.fill('#limit', '8', 'change');
      await app.fail(PATCH, 500);
      expect(errorOf('limit')).toBe('');
      await saved({ 'submissions.maxPerDay': 8 });
      expect(errorOf('limit')).toBe('');
      expect(input('limit').value).toBe('8');
    });

    it('saves also when the admin leaves the page at once', async () => {
      await open();
      await app.fill('#limit', '7', 'change');
      await click('approval');
      await app.router.navigateByUrl('/nowhere');
      await app.settled();
      await saved({ 'submissions.maxPerDay': 7 });
      expect(await saved({})).toEqual({ 'comments.requireApproval': true });
      expect(app.toasts).toEqual(['Saved']);
    });

    it('sends nothing twice: Enter, and then the field is left', async () => {
      await open();
      input('limit').value = '7';
      input('limit').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      input('limit').dispatchEvent(new Event('change', { bubbles: true }));
      await app.settled();
      await saved({ 'submissions.maxPerDay': 7 });
      await app.fill('#limit', '7', 'change');
      await app.expectNoCall();
    });
  });

  describe('who can register', () => {
    const domains = 'registration.allowedDomains';
    const policy = 'registration.policy';
    const restricted = { [policy]: 'domain_restricted', [domains]: ['acme.example'] };

    it('does not close the door before there is a domain', async () => {
      await open();
      expect(app.find('#domains')).toBeNull();
      await click('policy-domain_restricted');
      expect(input('policy-domain_restricted').checked).toBe(true);
      expect(app.texts('main .set [role="status"]')).toEqual([
        'Not active yet. Add at least one domain.',
      ]);
      await app.expectNoCall();
      await app.fill('#domains', 'acme.example', 'change');
      expect(await saved(restricted)).toEqual(restricted);
      expect(app.texts('main .set [role="status"]')).toEqual(['']);
      expect(input('policy-domain_restricted').checked).toBe(true);
    });

    it('goes back to "open" without a call when nothing was saved', async () => {
      await open();
      await click('policy-domain_restricted');
      await click('policy-open');
      expect(app.find('#domains')).toBeNull();
      expect(input('policy-open').checked).toBe(true);
      await app.expectNoCall();
    });

    it('saves the policy alone when there are domains from before', async () => {
      await open({ [domains]: ['acme.example'] });
      await click('policy-domain_restricted');
      expect(await saved(restricted)).toEqual({ [policy]: 'domain_restricted' });
      expect(input('domains').value).toBe('acme.example');
      await click('policy-open');
      expect(await saved({ [domains]: ['acme.example'] })).toEqual({ [policy]: 'open' });
      expect(app.find('#domains')).toBeNull();
    });

    it('cleans the list up before it is saved', async () => {
      await open(restricted);
      await app.fill('#domains', ' @Acme.Example,,b-c.example  acme.example;', 'change');
      const list = ['acme.example', 'b-c.example'];
      expect(await saved({ ...restricted, [domains]: list })).toEqual({ [domains]: list });
      expect(input('domains').value).toBe('acme.example, b-c.example');
    });

    it.each([
      ['', 'Add at least one domain, for example acme.example.'],
      ['acme.example, acme', '“acme” is not a domain. Write it like acme.example.'],
      ['me@acme.example', '“me@acme.example” is not a domain. Write it like acme.example.'],
    ])('does not send "%s", and says why', async (text, message) => {
      await open(restricted);
      await app.fill('#domains', text, 'change');
      expect(errorOf('domains')).toBe(message);
      await app.expectNoCall();
    });

    it('can be for invited people only, and back', async () => {
      await open(restricted);
      await click('policy-invite_only');
      expect(input('policy-invite_only').checked).toBe(true);
      expect(app.find('#domains')).toBeNull();
      const invited = { ...restricted, [policy]: 'invite_only' };
      expect(await saved(invited)).toEqual({ [policy]: 'invite_only' });
      await click('policy-domain_restricted');
      expect(await saved(restricted)).toEqual({ [policy]: 'domain_restricted' });
    });

    it('goes from "open" to "invited", and back', async () => {
      await open();
      await click('policy-invite_only');
      expect(await saved({ [policy]: 'invite_only' })).toEqual({ [policy]: 'invite_only' });
      expect(input('policy-invite_only').checked).toBe(true);
      await click('policy-open');
      expect(await saved({})).toEqual({ [policy]: 'open' });
      expect(input('policy-open').checked).toBe(true);
    });

    it('goes back to "invited" when no domain was written', async () => {
      await open({ [policy]: 'invite_only' });
      await click('policy-domain_restricted');
      await click('policy-invite_only');
      expect(input('policy-invite_only').checked).toBe(true);
      expect(app.find('#domains')).toBeNull();
      await app.expectNoCall();
    });

    it('stays on "domains" when the choice before it could not be saved', async () => {
      await open();
      await click('policy-invite_only');
      await click('policy-domain_restricted');
      await app.fail(PATCH, 500);
      expect(input('policy-domain_restricted').checked).toBe(true);
      expect(app.find('#domains')).not.toBeNull();
      await app.expectNoCall();
    });

    it('puts the policy back when the call fails', async () => {
      await open({ [domains]: ['acme.example'] });
      await click('policy-domain_restricted');
      await app.fail(PATCH, 500);
      expect(input('policy-open').checked).toBe(true);
      expect(app.find('#domains')).toBeNull();
    });
  });
});
