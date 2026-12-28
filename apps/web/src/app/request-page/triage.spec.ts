import { TestBed } from '@angular/core/testing';
import { RealApp, textOf } from '../../testing/real-app';
import { RequestsApi } from '../requests/requests-api';
import { ALICE, comment, commentPage, feedbackRequest, requestPage } from '../../testing/requests';

const PATCH = 'PATCH /api/admin/requests/r1';
const statuses = [
  { id: 's1', name: 'New', nameAr: 'جديد', color: 'blue', progress: 0, isDefault: true },
  { id: 's3', name: 'Planned', nameAr: 'مخطط له', color: 'violet', progress: 40, isDefault: false },
] as const;

/** An option cannot hold a `bdi`, so two characters around the name keep its "?" or "+" in place. */
const isolated = (name: string) => `\u2068${name}\u2069`;

describe('Triage', () => {
  let app: RealApp;

  const status = () => app.find<HTMLSelectElement>('#triage-status')!;
  const pin = () => app.find<HTMLInputElement>('#triage-pin')!;
  const togglePin = async () => {
    pin().focus();
    pin().click();
    await app.settled();
  };

  async function open(request = feedbackRequest(), roles: ('user' | 'admin')[] = ['admin']) {
    app = await RealApp.open('/requests/r1', { roles, data: { statuses: [...statuses] } });
    await app.answer('GET /api/requests/r1', request);
    await app.answer(
      'GET /api/requests/r1/comments',
      commentPage([comment(), comment({ id: 'k2', author: ALICE })]),
    );
  }
  const deleteButtons = () => app.texts('main .link.red, main .btn.danger');

  it('is there for an admin only, and so is "Delete" on the comments of others', async () => {
    await open(feedbackRequest(), ['user']);
    expect(app.find('app-triage')).toBeNull();
    expect(app.texts('app-comments article .link')).toEqual([
      'Edit this comment',
      'Delete this comment',
    ]);
  });

  it('lets an admin delete everything, but edit only their own', async () => {
    await open();
    expect(app.texts('app-comments article .link')).toEqual([
      'Delete this comment',
      'Edit this comment',
      'Delete this comment',
    ]);
    await app.press('Delete request', 'app-triage');
    expect(app.find<HTMLDialogElement>('.page > app-confirm dialog')?.open).toBe(true);
    await app.press('Delete request', '.page > app-confirm');
    await app.answer('DELETE /api/requests/r1', null, 204);
    expect(app.router.url).toBe('/');
    await app.answerBoard();
  });

  it('has no second delete button on the own request of an admin', async () => {
    await open(feedbackRequest({ author: ALICE }));
    expect(app.find('app-triage .danger')).toBeNull();
    expect(deleteButtons()).toContain('Delete');
  });

  it('says the Arabic names on the Arabic page, and sends the same ids', async () => {
    await open(
      feedbackRequest({
        status: { id: 's9', name: 'Old one', nameAr: null, color: 'blue', progress: 5 },
      }),
    );
    await app.speak('ar');
    expect(app.texts('#triage-status option')).toEqual(
      ['جديد', 'مخطط له', 'Old one'].map(isolated),
    );
    expect(app.all('#triage-status option').map((o) => (o as HTMLOptionElement).value)).toEqual([
      's1',
      's3',
      's9',
    ]);
  });

  it('saves a new status at once', async () => {
    await open();
    expect(status().value).toBe('s1');
    expect(app.texts('#triage-status option')).toEqual(['New', 'Planned'].map(isolated));
    await app.fill('#triage-status', 's3', 'change');
    const { request } = await app.answer(PATCH, feedbackRequest({ status: { ...statuses[1] } }));
    expect(request.body).toEqual({ statusId: 's3' });
    expect(textOf(app.find('.track [aria-current="step"]'))).toBe('Planned');
    expect(app.toasts).toEqual(['Status changed']);
  });

  it('pins and unpins', async () => {
    await open();
    await togglePin();
    const { request } = await app.answer(PATCH, feedbackRequest({ pinned: true }));
    expect(request.body).toEqual({ pinned: true });
    expect(app.find('.lead .pinned')).not.toBeNull();
    expect(app.toasts).toEqual(['Pinned to the top of the board']);
    expect(document.activeElement).toBe(pin());
    await togglePin();
    const second = await app.answer(PATCH, feedbackRequest());
    expect(second.request.body).toEqual({ pinned: false });
    expect(app.toasts).toContain('Unpinned');
  });

  it('puts the control back when the call fails, and says why', async () => {
    await open();
    await app.fill('#triage-status', 's3', 'change');
    await app.fail(PATCH, 500);
    expect(status().value).toBe('s1');
    await togglePin();
    await app.fail(PATCH, 403);
    expect(pin().checked).toBe(false);
    expect(app.toasts).toHaveLength(2);
    // A status that was retired meanwhile: a refused field, for which no form is there.
    await app.fill('#triage-status', 's3', 'change');
    await app.fail(PATCH, 400, 'validation_failed', { statusId: 'must be in use' });
    expect(status().value).toBe('s1');
    expect(app.toasts).toContain('That did not work. Try again.');
  });

  it('sends one change after the other, so that the last answer is the newest', async () => {
    await open();
    await app.fill('#triage-status', 's3', 'change');
    await togglePin();
    const status = { ...statuses[1] };
    const first = await app.answer(PATCH, feedbackRequest({ status }));
    expect(first.request.body).toEqual({ statusId: 's3' });
    expect(pin().checked).toBe(true);
    await app.answer(PATCH, feedbackRequest({ status, pinned: true }));
    expect(pin().checked).toBe(true);
    expect(textOf(app.find('.track [aria-current="step"]'))).toBe('Planned');
  });

  it('keeps the order also when the admin leaves and opens the page again', async () => {
    await open();
    await app.fill('#triage-status', 's3', 'change');
    await app.press('Board', 'header');
    await app.answerBoard(requestPage([feedbackRequest()]));
    await app.press('Dark mode for the reports', '.item');
    await app.answer('GET /api/requests/r1', feedbackRequest());
    await app.answer('GET /api/requests/r1/comments', commentPage([]));
    await togglePin();
    // Exactly one call: the second change waits for the first.
    const status = { ...statuses[1] };
    const first = await app.answer(PATCH, feedbackRequest({ status }));
    expect(first.request.body).toEqual({ statusId: 's3' });
    const second = await app.fail(PATCH, 500);
    expect(second.request.body).toEqual({ pinned: true });
    expect(pin().checked).toBe(false);
    expect(textOf(app.find('.track [aria-current="step"]'))).toBe('Planned');
  });

  it('without an answer does not hold back a change of another request', async () => {
    await open();
    await togglePin();
    const api = TestBed.inject(RequestsApi);
    api.triage('r1', { statusId: 's3' }).subscribe({ error: () => undefined });
    api.triage('r2', { pinned: true }).subscribe();
    await app.answer('PATCH /api/admin/requests/r2', feedbackRequest({ id: 'r2', pinned: true }));
    // The next one of the same request still waits.
    const first = await app.fail(PATCH, 0);
    expect(first.request.body).toEqual({ pinned: true });
    expect(pin().checked).toBe(false);
    expect((await app.call(PATCH)).request.body).toEqual({ statusId: 's3' });
  });

  it('is on the board also when the user leaves before the answer', async () => {
    await open();
    await togglePin();
    await app.press('Board', 'header');
    await app.answerBoard(requestPage([feedbackRequest()]));
    expect(app.find('.item .pinned')).toBeNull();
    const pinned = feedbackRequest({ pinned: true });
    await app.answer(PATCH, pinned);
    await app.answerBoard(requestPage([pinned]));
    expect(app.find('.item .pinned')).not.toBeNull();
    expect(app.toasts).toEqual(['Pinned to the top of the board']);
  });

  it('does not take over a vote that is newer than the change', async () => {
    await open();
    await togglePin();
    app.find('.vote')!.click();
    await app.answer('PUT /api/requests/r1/vote', { voteCount: 3, hasVoted: true });
    await app.answer(PATCH, feedbackRequest({ pinned: true }));
    expect(app.find('.lead .pinned')).not.toBeNull();
    expect(app.find('.vote')?.getAttribute('aria-pressed')).toBe('true');
    expect(app.texts('.dl dd')[2]).toBe('3');
  });

  it('offers a retired status only while the request has it', async () => {
    const retired = {
      id: 's9',
      name: 'Old one',
      nameAr: null,
      color: 'grey',
      progress: 10,
    } as const;
    await open(feedbackRequest({ status: retired }));
    expect(app.texts('#triage-status option')).toEqual(['New', 'Planned', 'Old one'].map(isolated));
    expect(status().value).toBe('s9');
  });

  it('gives an admin the link "Recent", whatever their defaults are', async () => {
    app = await RealApp.open('/', { roles: ['admin'], settings: { 'list.sort': 'top' } });
    await app.answer('GET /api/requests', { items: [], page: 1, pageSize: 10, total: 0 });
    const current = () =>
      ['Board', 'Recent'].filter(
        (name) => app.control(name, 'nav').getAttribute('aria-current') !== null,
      );
    expect(current()).toEqual(['Board']);
    await app.press('Recent');
    expect(app.router.url).toBe('/?sort=new');
    expect(current()).toEqual(['Recent']);
    const { request } = await app.answer('GET /api/requests', {
      items: [],
      page: 1,
      pageSize: 10,
      total: 0,
    });
    expect(request.params.get('sort')).toBe('new');

    // The second page is a part of the same list. Another filter is not.
    await app.router.navigateByUrl('/?sort=new&page=2');
    await app.settled();
    expect(current()).toEqual(['Recent']);
    await app.router.navigateByUrl('/?sort=new&q=dark');
    await app.settled();
    expect(current()).toEqual(['Board']);

    TestBed.resetTestingModule();
    app = await RealApp.open('/');
    expect(app.texts('nav a')).toEqual(['Board']);
  });

  it('has no second link to the newest requests when the board opens with them', async () => {
    app = await RealApp.open('/', { roles: ['admin'] });
    expect(app.texts('nav a')).toEqual(['Board', 'Triage', 'Admin']);
    expect(app.control('Board', 'nav').getAttribute('aria-current')).toBe('page');
  });
});
