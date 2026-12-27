import { RealApp, textOf } from '../../testing/real-app';
import { ALICE, comment } from '../../testing/requests';
import { QueuedComment } from './queue-store';

const QUEUE = 'GET /api/admin/comments';
const approval = (id: string) => `POST /api/admin/comments/${id}/approve`;

const queued = (own: Partial<QueuedComment> = {}): QueuedComment => ({
  ...comment({ status: 'pending' }),
  updatedAt: '2026-12-24T10:00:00.000Z',
  request: { id: 'r1', title: 'Dark mode for the reports' },
  ...own,
});
const two = () => [queued(), queued({ id: 'k2', author: ALICE, body: 'Another' })];

describe('Triage page', () => {
  let app: RealApp;

  async function open(rows: QueuedComment[] = two(), on = true) {
    app = await RealApp.open('/triage', {
      roles: ['user', 'admin'],
      settings: { 'comments.requireApproval': on },
    });
    const { request } = await app.answer(QUEUE, rows);
    expect(request.params.get('status')).toBe('pending');
  }
  const bodies = () => app.texts('.q p');
  const row = (index: number) => `.q:nth-of-type(${index})`;

  it('lists what waits, as plain text, with a link to the request', async () => {
    await open([
      queued({ body: '<b>Me</b> {{name}}', request: { id: 'r7', title: '<i>A</i> {{title}}' } }),
      queued({ id: 'k2', author: null }),
      queued({ id: 'k3', author: ALICE }),
    ]);
    expect(textOf(app.find('h1'))).toBe('Triage');
    expect(bodies()[0]).toBe('<b>Me</b> {{name}}');
    expect(app.texts('.q b')).toEqual(['Bob Miller', 'Deleted user', 'You']);
    const link = app.find('.q a')!;
    expect([textOf(link), link.getAttribute('href')]).toEqual([
      '<i>A</i> {{title}}',
      '/requests/r7',
    ]);
  });

  it('is in the header for admins, and only for them', async () => {
    await open();
    expect(app.control('Triage', 'nav').getAttribute('aria-current')).toBe('page');
    await app.press('Admin', 'nav');
    expect(app.control('Triage', 'nav').getAttribute('aria-current')).toBeNull();
  });

  it('does not exist for others', async () => {
    app = await RealApp.open('/triage');
    expect(app.find('nav a[href="/triage"]')).toBeNull();
    expect(app.find('.q')).toBeNull();
    expect(textOf(app.find('h1'))).toBe('Page not found');
    await app.expectNoCall();
  });

  it('says what the page is for', async () => {
    await open();
    expect(app.texts('.head p')).toEqual([
      'Comments that wait for your approval. To change the status of a request or to pin it, open the request.',
    ]);
  });

  it('says that nothing waits', async () => {
    await open([]);
    expect(app.texts('#queue + p')).toEqual(['None right now.']);
    expect(app.find('.state')).toBeNull();
  });

  it('says that approval is off, with a link to the setting', async () => {
    await open([], false);
    expect(app.texts('.state h2')).toEqual(['Approval is off']);
    expect(app.texts('.state p')).toEqual([
      'Comments are published immediately. When you require approval, they wait here first.',
    ]);
    await app.press('Rules and features', '.state');
    expect(app.router.url).toBe('/admin/settings');
  });

  it('shows what still waits after approval was switched off', async () => {
    await open(two(), false);
    expect(bodies()).toHaveLength(2);
    expect(app.find('.state')).toBeNull();
  });

  it('has a loading and an error state', async () => {
    app = await RealApp.open('/triage', { roles: ['user', 'admin'] });
    expect(app.all('.sk').length).toBeGreaterThan(0);
    await app.fail(QUEUE, 500);
    expect(app.toasts).toEqual([]);
    await app.press('Try again');
    await app.answer(QUEUE, two());
    expect(bodies()).toEqual(['A comment', 'Another']);
  });

  describe('approve', () => {
    it('sends the text it has shown, once, and takes the row away', async () => {
      await open();
      app.control('Approve', row(1)).click();
      app.control('Approve', row(1)).click();
      const { request } = await app.answer(approval('k1'), comment());
      expect(request.body).toEqual({ updatedAt: '2026-12-24T10:00:00.000Z' });
      expect(bodies()).toEqual(['Another']);
      expect(app.toasts).toEqual(['Comment approved']);
      await app.expectNoCall();
    });

    it('takes two rows at the same time', async () => {
      await open();
      await app.press('Approve', row(1));
      await app.press('Approve', row(2));
      await app.answer(approval('k2'), comment({ id: 'k2' }));
      expect(bodies()).toEqual(['A comment']);
      await app.answer(approval('k1'), comment());
      expect(bodies()).toEqual([]);
      expect(app.focused).not.toBe('nothing');
    });

    it('shows the new text when the author has changed it meanwhile', async () => {
      await open();
      await app.press('Approve', row(1));
      await app.fail(approval('k1'), 409, 'comment_changed');
      expect(app.toasts).toEqual([
        'The author has just changed this comment. Read it again before you approve it.',
      ]);
      const later = '2026-12-24T11:00:00.000Z';
      await app.answer(QUEUE, [queued({ body: 'Changed', updatedAt: later }), two()[1]]);
      expect(bodies()).toEqual(['Changed', 'Another']);
      await app.press('Approve', row(1));
      const { request } = await app.answer(approval('k1'), comment());
      expect(request.body).toEqual({ updatedAt: later });
    });

    it('does not bring back a row from an older answer', async () => {
      await open();
      await app.press('Approve', row(1));
      await app.press('Approve', row(2));
      await app.fail(approval('k1'), 409, 'comment_changed');
      // The queue is on its way again, and was read before this approval.
      await app.answer(approval('k2'), comment({ id: 'k2' }));
      await app.answer(QUEUE, two());
      expect(bodies()).toEqual(['A comment']);
    });

    it('shows a comment again that was changed after its approval', async () => {
      await open();
      await app.press('Approve', row(1));
      await app.answer(approval('k1'), comment());
      await app.press('Approve', row(1));
      await app.fail(approval('k2'), 409, 'comment_changed');
      const again = queued({ body: 'Once more', updatedAt: '2026-12-24T11:00:00.000Z' });
      await app.answer(QUEUE, [again, queued({ id: 'k2', author: ALICE, body: 'Another' })]);
      expect(bodies()).toEqual(['Once more', 'Another']);
    });

    it('takes the row away when the comment is gone', async () => {
      await open();
      await app.press('Approve', row(1));
      await app.fail(approval('k1'), 404);
      expect(bodies()).toEqual(['Another']);
      expect(app.toasts).toEqual(['This does not exist any more.']);
    });

    it('can be tried again after an error', async () => {
      await open();
      await app.press('Approve', row(1));
      await app.fail(approval('k1'), 500);
      expect(app.toasts).toEqual(['Something went wrong on our side. Try again in a moment.']);
      await app.press('Approve', row(1));
      await app.answer(approval('k1'), comment());
      expect(bodies()).toEqual(['Another']);
    });

    it('is told also after leaving the page', async () => {
      await open();
      await app.press('Approve', row(1));
      await app.press('Admin', 'nav');
      await app.answer(approval('k1'), comment());
      expect(app.toasts).toEqual(['Comment approved']);
    });
  });

  describe('delete', () => {
    const DELETE = 'DELETE /api/comments/k1';

    it('asks first, then deletes once', async () => {
      await open();
      await app.press('Delete comment', row(1));
      await app.expectNoCall();
      app.control('Delete comment', 'dialog').click();
      app.control('Delete comment', 'dialog').click();
      // It cannot be closed while the call runs.
      expect(app.escape()).toBe(true);
      await app.answer(DELETE, null, 204);
      expect(app.find<HTMLDialogElement>('app-confirm dialog')!.open).toBe(false);
      expect(bodies()).toEqual(['Another']);
      expect(app.toasts).toEqual(['Comment deleted']);
      await app.expectNoCall();
    });

    it.each([
      [404, ['Another']],
      [500, ['A comment', 'Another']],
    ])('closes the question after a %i', async (status, left) => {
      await open();
      await app.press('Delete comment', row(1));
      await app.press('Delete comment', 'dialog');
      await app.fail(DELETE, status);
      expect(app.find<HTMLDialogElement>('app-confirm dialog')!.open).toBe(false);
      expect(bodies()).toEqual(left);
      expect(app.toasts).toHaveLength(1);
    });
  });
});
