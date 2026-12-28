import { RealApp, textOf } from '../../testing/real-app';
import { ALICE, BOB, comment, commentPage, feedbackRequest } from '../../testing/requests';

const LIST = 'GET /api/requests/r1/comments';
const POST = 'POST /api/requests/r1/comments';

describe('Comments', () => {
  let app: RealApp;

  const heading = () => textOf(app.find('#comments'));
  const bodies = () => app.texts('app-comments article p');
  const field = (id: string) => app.find<HTMLTextAreaElement>(`#${id}`)!;
  const errorOf = (id: string) => {
    expect(field(id).getAttribute('aria-describedby')).toBe(`${id}-error`);
    return textOf(app.find(`#${id}-error`));
  };

  async function open(comments = [comment(), comment({ id: 'k2', author: ALICE, body: 'Mine' })]) {
    app = await RealApp.open('/requests/r1');
    await app.answer('GET /api/requests/r1', feedbackRequest({ commentCount: comments.length }));
    await app.answer(LIST, commentPage(comments));
  }

  it('shows them as the API sends them, as plain text', async () => {
    await open([
      comment({ body: '<b>Me</b> too\nplease', edited: true }),
      comment({ id: 'k2', author: ALICE }),
      comment({ id: 'k3', author: null }),
    ]);
    expect(heading()).toBe('3 comments');
    expect(app.find('app-comments article p')?.textContent).toBe('<b>Me</b> too\nplease');
    expect(app.texts('app-comments article b')).toEqual(['Bob Miller', 'You', 'Deleted user']);
    expect(app.texts('app-comments .by .small')).toEqual([
      '2 days ago, edited',
      '2 days ago',
      '2 days ago',
    ]);
    // Edit and delete only on the user's own.
    expect(app.all('app-comments article').map((a) => a.querySelectorAll('button').length)).toEqual(
      [0, 2, 0],
    );
  });

  it('has a loading, an empty and an error state', async () => {
    app = await RealApp.open('/requests/r1');
    await app.answer('GET /api/requests/r1', feedbackRequest({ commentCount: 1 }));
    expect(heading()).toBe('1 comment');
    expect(app.all('app-comments .sk').length).toBeGreaterThan(0);
    await app.fail(LIST, 500);
    expect(textOf(app.find('app-comments .state h2'))).toBe('The comments did not load');
    expect(app.toasts).toEqual([]);
    await app.press('Try again');
    await app.answer(LIST, commentPage([]));
    expect(heading()).toBe('No comments yet');
    expect(app.focused).not.toBe('nothing');
    expect(field('comment-new')).not.toBeNull();
  });

  describe('add', () => {
    it('posts once, shows the comment at the end and empties the field', async () => {
      await open();
      await app.fill('#comment-new', '  Me too ');
      app.control('Post comment').click();
      app.control('Post comment').click();
      const posted = comment({ id: 'k3', author: ALICE, body: 'Me too' });
      const { request } = await app.answer(POST, posted, 201);
      expect(request.body).toEqual({ body: 'Me too' });
      expect(bodies()).toEqual(['A comment', 'Mine', 'Me too']);
      expect(heading()).toBe('3 comments');
      expect(field('comment-new').value).toBe('');
      expect(app.toasts).toEqual(['Comment posted']);
      await app.expectNoCall();
    });

    it.each([
      ['Me too, and more', 'and more'],
      ['Not me', 'Not me'],
    ])('keeps what the user types meanwhile: %s', async (typed, left) => {
      await open();
      await app.fill('#comment-new', 'Me too,');
      await app.press('Post comment');
      await app.fill('#comment-new', typed);
      await app.answer(POST, comment({ id: 'k3', author: ALICE, body: 'Me too,' }), 201);
      expect(field('comment-new').value).toBe(left);
    });

    it('asks for a text, and keeps it when the call fails', async () => {
      await open();
      await app.fill('#comment-new', '   ');
      await app.press('Post comment');
      expect(errorOf('comment-new')).toBe('Write something before posting.');
      expect(field('comment-new').getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(field('comment-new'));
      await app.fill('#comment-new', 'Me too');
      expect(errorOf('comment-new')).toBe('');

      await app.press('Post comment');
      await app.fail(POST, 500);
      expect(field('comment-new').value).toBe('Me too');
      expect(app.toasts).toEqual(['Something went wrong on our side. Try again in a moment.']);
      await app.press('Post comment');
      await app.fail(POST, 400, 'validation_failed', { body: 'In English.' });
      expect(errorOf('comment-new')).toBe('Write 1 to 600 characters.');
    });
  });

  describe('with approval', () => {
    const waits = comment({ id: 'k2', author: ALICE, body: 'Mine', status: 'pending' });
    const labels = () => app.texts('app-comments article .tag');

    async function openWith(roles: ('user' | 'admin')[], on = true) {
      app = await RealApp.open('/requests/r1', {
        roles,
        settings: { 'comments.requireApproval': on },
      });
      await app.answer('GET /api/requests/r1', feedbackRequest({ commentCount: 1 }));
      await app.answer(LIST, commentPage([comment(), waits]));
    }

    it('marks what waits, and does not count it', async () => {
      await openWith(['user']);
      expect(labels()).toEqual(['Waiting for approval']);
      expect(app.texts('app-comments article.wait p')).toEqual(['Mine']);
      expect(heading()).toBe('1 comment');
    });

    it.each([
      [['user'], true, true],
      [['user'], false, false],
      [['user', 'admin'], true, false],
    ] as [('user' | 'admin')[], boolean, boolean][])(
      'tells %j with approval %s before they write: %s',
      async (roles, on, told) => {
        await openWith(roles, on);
        expect(app.texts('#comment-new-hint')).toEqual(
          told ? ['An admin approves comments before others see them.'] : [],
        );
        expect(field('comment-new').getAttribute('aria-describedby')).toBe(
          told ? 'comment-new-hint comment-new-error' : 'comment-new-error',
        );
      },
    );

    // The answer decides, not the setting: it can be older than the page.
    it.each([
      ['pending', 'Sent for approval', 1],
      ['visible', 'Comment posted', 2],
    ] as const)('says what happened to a new one: %s', async (status, message, count) => {
      await openWith(['user'], false);
      await app.fill('#comment-new', 'New');
      await app.press('Post comment');
      await app.answer(POST, comment({ id: 'k3', author: ALICE, body: 'New', status }), 201);
      expect(app.toasts).toEqual([message]);
      expect(bodies()).toContain('New');
      expect(heading()).toBe(count === 1 ? '1 comment' : '2 comments');
    });

    it('says when an edit waits again', async () => {
      await open();
      await app.press('Edit this comment');
      await app.fill('#comment-edit', 'Better');
      await app.press('Save');
      const saved = comment({ id: 'k2', author: ALICE, body: 'Better', status: 'pending' });
      await app.answer('PATCH /api/comments/k2', saved);
      expect(app.toasts).toEqual(['Sent for approval']);
      expect(labels()).toEqual(['Waiting for approval']);
      expect(heading()).toBe('1 comment');
    });
  });

  describe('edit', () => {
    const PATCH = 'PATCH /api/comments/k2';

    beforeEach(async () => {
      await open();
      await app.press('Edit this comment');
    });

    it('happens in place, and gives the focus back', async () => {
      expect(document.activeElement).toBe(field('comment-edit'));
      expect(field('comment-edit').value).toBe('Mine');
      await app.fill('#comment-edit', ' Better ');
      app.control('Save').click();
      app.control('Save').click();
      const saved = comment({ id: 'k2', author: ALICE, body: 'Better', edited: true });
      const { request } = await app.answer(PATCH, saved);
      expect(request.body).toEqual({ body: 'Better' });
      expect(bodies()).toEqual(['A comment', 'Better']);
      expect(app.focused).toBe('Edit this comment');
      expect(app.toasts).toEqual(['Changes saved']);
      await app.expectNoCall();
    });

    it('holds the text while it is being saved, also when the user leaves', async () => {
      await app.fill('#comment-edit', 'Better');
      await app.press('Save');
      expect(field('comment-edit').readOnly).toBe(true);
      await app.press('Board');
      await app.answerBoard();
      await app.answer(PATCH, comment({ id: 'k2', author: ALICE, body: 'Better', edited: true }));
      expect(app.toasts).toEqual(['Changes saved']);
    });

    it('can be left without a change', async () => {
      await app.fill('#comment-edit', 'Something else');
      await app.press('Cancel', '.cms');
      expect(bodies()).toEqual(['A comment', 'Mine']);
      expect(app.focused).toBe('Edit this comment');
      await app.expectNoCall();
    });

    it('refuses an empty text, and stays open when the call fails', async () => {
      await app.fill('#comment-edit', ' ');
      await app.press('Save');
      expect(errorOf('comment-edit')).toBe('A comment cannot be empty. Delete it instead.');
      expect(document.activeElement).toBe(field('comment-edit'));
      await app.fill('#comment-edit', 'Better');
      await app.press('Save');
      await app.fail(PATCH, 503);
      expect(field('comment-edit').value).toBe('Better');
      expect(app.toasts).toHaveLength(1);
    });

    it('takes a comment away that somebody deleted meanwhile', async () => {
      await app.fill('#comment-edit', 'Better');
      await app.press('Save');
      await app.fail(PATCH, 404);
      expect(bodies()).toEqual(['A comment']);
      // Whether the request is still there.
      await app.answer(LIST, commentPage([comment()]));
      expect(bodies()).toEqual(['A comment']);
      expect(app.toasts).toEqual(['This does not exist any more.']);
      expect(app.focused).toBe('1 comment');
    });
  });

  describe('delete', () => {
    const DELETE = 'DELETE /api/comments/k2';
    const question = () => app.find<HTMLDialogElement>('app-comments dialog');

    beforeEach(async () => {
      await open();
      await app.press('Delete this comment');
      expect(question()?.open).toBe(true);
      expect(app.focused).toBe('Cancel');
    });

    it('asks first, deletes once, and the focus goes to the heading', async () => {
      app.control('Delete comment').click();
      app.control('Delete comment').click();
      await app.settled();
      await app.answer(DELETE, null, 204);
      expect(question()?.open).toBe(false);
      expect(bodies()).toEqual(['A comment']);
      expect(heading()).toBe('1 comment');
      expect(app.focused).toBe('1 comment');
      expect(app.toasts).toEqual(['Comment deleted']);
      await app.expectNoCall();
    });

    it('keeps the question open until the answer', async () => {
      expect(app.escape()).toBe(false);
      app.control('Delete comment').click();
      expect(app.escape()).toBe(true);
      await app.settled();
      await app.press('Cancel', 'app-comments app-confirm');
      expect(question()?.open).toBe(true);
      await app.fail(DELETE, 503);
      expect(question()?.open).toBe(false);
      expect(app.escape()).toBe(false);
    });

    it('keeps the comment when the call fails', async () => {
      await app.press('Delete comment');
      await app.fail(DELETE, 500);
      expect(question()?.open).toBe(false);
      expect(bodies()).toEqual(['A comment', 'Mine']);
      expect(app.focused).toBe('Delete this comment');
      expect(app.toasts).toHaveLength(1);
    });

    it('does nothing on "Cancel"', async () => {
      await app.press('Cancel', 'app-comments app-confirm');
      expect(app.focused).toBe('Delete this comment');
      await app.expectNoCall();
    });
  });

  describe('in pages', () => {
    const NEXT = 'place 1';
    const minute = (number: number) => new Date(Date.UTC(2026, 0, 1, 0, number)).toISOString();
    const numbered = (from: number, to: number, own = {}) =>
      Array.from({ length: to - from + 1 }, (_, index) => {
        const number = String(from + index).padStart(2, '0');
        return comment({
          id: `c${number}`,
          body: `Number ${number}`,
          createdAt: minute(from + index),
          ...own,
        });
      });
    const texts = (from: number, to: number) => numbered(from, to).map(({ body }) => body);
    const status = () => textOf(app.find('app-comments [role="status"]'));
    const mine = (own = {}) =>
      comment({ id: 'c99', author: ALICE, body: 'My new one', createdAt: minute(99), ...own });

    beforeEach(async () => {
      app = await RealApp.open('/requests/r1');
      await app.answer('GET /api/requests/r1', feedbackRequest({ commentCount: 25 }));
      const { request } = await app.answer(
        LIST,
        commentPage(numbered(1, 10), { total: 25, next: NEXT }),
      );
      expect(request.params.keys()).toEqual([]);
    });

    it('shows the first page, the number of all, and more on request', async () => {
      expect(bodies()).toEqual(texts(1, 10));
      expect(heading()).toBe('25 comments');
      expect(status()).toBe('');

      app.control('Load more').focus();
      app.control('Load more').click();
      app.control('Load more').click();
      await app.settled();
      expect(app.control('Load more').getAttribute('aria-disabled')).toBe('true');
      const second = commentPage(numbered(11, 20), { total: 25, next: 'place 2' });
      const { request } = await app.answer(LIST, second);
      expect(request.params.get('after')).toBe(NEXT);
      expect(bodies()).toEqual(texts(1, 20));
      expect(status()).toBe('Comments shown: 20 of 25');
      expect(document.activeElement?.id).toBe('comment-c11');

      await app.press('Load more');
      const last = await app.answer(LIST, commentPage(numbered(21, 25), { total: 25 }));
      expect(last.request.params.get('after')).toBe('place 2');
      expect(bodies()).toEqual(texts(1, 25));
      expect(heading()).toBe('25 comments');
      expect(app.texts('app-comments .more button')).toEqual([]);
      expect(document.activeElement?.id).toBe('comment-c21');
      await app.expectNoCall();
    });

    it('leaves the focus where the user has put it meanwhile', async () => {
      await app.press('Load more');
      field('comment-new').focus();
      await app.answer(LIST, commentPage(numbered(11, 20), { total: 25, next: 'place 2' }));
      expect(document.activeElement).toBe(field('comment-new'));
    });

    it('moves the focus to the heading when there was nothing more', async () => {
      await app.press('Load more');
      await app.answer(LIST, commentPage([], { total: 9 }));
      expect(app.focused).toBe('10 comments');
      expect(status()).toBe('Comments shown: 10 of 10');
    });

    it('shows a new one at once, and once, in its place when all are there', async () => {
      await app.fill('#comment-new', 'My new one');
      await app.press('Post comment');
      await app.answer(POST, mine(), 201);
      expect(bodies()).toEqual([...texts(1, 10), 'My new one']);
      expect(heading()).toBe('26 comments');

      await app.press('Load more');
      // Somebody else was a moment quicker.
      const rest = [...numbered(11, 25), comment({ id: 'c98', createdAt: minute(98) }), mine()];
      await app.answer(LIST, commentPage(rest, { total: 27 }));
      expect(bodies()).toEqual([...texts(1, 25), 'A comment', 'My new one']);
      expect(heading()).toBe('27 comments');
    });

    it('does not show it twice when the page is quicker than the answer', async () => {
      await app.fill('#comment-new', 'My new one');
      await app.press('Post comment');
      const post = await app.call(POST);
      await app.press('Load more');
      await app.answer(LIST, commentPage([...numbered(11, 25), mine()], { total: 26 }));
      post.flush(mine(), { status: 201, statusText: 'x' });
      await app.settled();
      expect(bodies()).toEqual([...texts(1, 25), 'My new one']);
      expect(heading()).toBe('26 comments');
    });

    it('asks again when something has changed while a page was on its way', async () => {
      await app.fill('#comment-new', 'My new one');
      await app.press('Post comment');
      await app.answer(POST, mine(), 201);
      await app.press('Load more');
      const late = await app.call(LIST);
      await app.press('Delete this comment');
      await app.press('Delete comment');
      await app.answer('DELETE /api/comments/c99', null, 204);
      expect(late.cancelled).toBe(true);
      await app.answer(LIST, commentPage(numbered(11, 25), { total: 25 }));
      expect(bodies()).toEqual(texts(1, 25));
      expect(heading()).toBe('25 comments');
    });

    it('does not count what waits, before and after everything is loaded', async () => {
      await app.fill('#comment-new', 'My new one');
      await app.press('Post comment');
      const waits = mine({ status: 'pending' });
      await app.answer(POST, waits, 201);
      expect(heading()).toBe('25 comments');
      await app.press('Load more');
      await app.answer(LIST, commentPage([...numbered(11, 25), waits], { total: 26 }));
      expect(heading()).toBe('25 comments');
    });

    it.each([
      [0, 'No connection. Check your network and try again.'],
      [500, 'Something went wrong on our side. Try again in a moment.'],
    ])('keeps what is loaded after the error %i, and tries again', async (code, message) => {
      await app.press('Load more');
      if (code) await app.fail(LIST, code);
      else {
        (await app.call(LIST)).error(new ProgressEvent('error'));
        await app.settled();
      }
      expect(status()).toBe(message);
      expect(app.toasts).toEqual([]);
      expect(bodies()).toEqual(texts(1, 10));
      expect(app.focused).toBe('Load more');
      await app.press('Load more');
      expect(status()).toBe('');
      await app.answer(LIST, commentPage(numbered(11, 25), { total: 25 }));
      expect(bodies()).toEqual(texts(1, 25));
    });

    it('says in Arabic too how many there are', async () => {
      await app.speak('ar');
      await app.press('تحميل المزيد');
      await app.answer(LIST, commentPage(numbered(11, 20), { total: 25, next: 'place 2' }));
      expect(status()).toBe('التعليقات المعروضة: 20 من 25');
    });
  });

  it('does not close the form of a second comment when the first one is saved', async () => {
    const mine = (id: string, body: string) => comment({ id, author: ALICE, body });
    await open([mine('k2', 'First'), mine('k3', 'Second')]);
    field('comment-edit-k2').click();
    await app.settled();
    await app.fill('#comment-edit', 'First, better');
    await app.press('Save');
    field('comment-edit-k3').click();
    await app.settled();
    expect(field('comment-edit').value).toBe('First, better');
    await app.answer('PATCH /api/comments/k2', mine('k2', 'First, better'));
    expect(bodies()).toEqual(['First, better', 'Second']);
    expect(app.focused).toBe('Edit this comment');
  });

  it('names the author of a comment for the user, whoever it is', async () => {
    await open([comment({ author: BOB })]);
    expect(app.texts('app-comments article .av')).toEqual(['BM']);
  });
});
