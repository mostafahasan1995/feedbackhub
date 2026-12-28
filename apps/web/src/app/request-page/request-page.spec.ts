import { TestBed } from '@angular/core/testing';
import { RealApp, textOf } from '../../testing/real-app';
import { ALICE, comment, commentPage, feedbackRequest, requestPage } from '../../testing/requests';
import { RequestsApi } from '../requests/requests-api';

const ONE = 'GET /api/requests/r1';
const COMMENTS = 'GET /api/requests/r1/comments';
const SAVE = 'PATCH /api/requests/r1';
const DELETE = 'DELETE /api/requests/r1';
const statuses = [
  { id: 's1', name: 'New', nameAr: 'جديد', color: 'blue', progress: 0, isDefault: true },
  { id: 's3', name: 'Planned', nameAr: 'مخطط له', color: 'violet', progress: 40, isDefault: false },
  { id: 's5', name: 'Done', nameAr: 'مكتمل', color: 'green', progress: 100, isDefault: false },
  { id: 's6', name: 'Declined', nameAr: 'مرفوض', color: 'grey', progress: null, isDefault: false },
] as const;

describe('Request page', () => {
  let app: RealApp;

  const field = (name: string) => app.find<HTMLInputElement>(`main [data-field="${name}"]`);
  const heading = () => textOf(app.find('main h1'));

  async function open(request = feedbackRequest(), roles?: ('user' | 'admin')[]) {
    app = await RealApp.open('/requests/r1', { roles, data: { statuses: [...statuses] } });
    await app.answer(ONE, request);
    await app.answer(COMMENTS, commentPage([]));
  }
  const openMine = () => open(feedbackRequest({ author: ALICE }));

  it('opens from the board, with the focus on the title when it is there', async () => {
    app = await RealApp.open('/');
    await app.answer('GET /api/requests', requestPage([feedbackRequest()]));
    await app.press('Dark mode for the reports');
    expect(app.router.url).toBe('/requests/r1');
    expect(app.focused).toBe('Loading the request');
    await app.answer(ONE, feedbackRequest());
    await app.answer(COMMENTS, commentPage([]));
    expect(app.focused).toBe('Dark mode for the reports');
    expect(app.all('main h1')).toHaveLength(1);
  });

  it.each([
    ['/?status=s1&sort=top&page=2&q=dark', '/?status=s1&sort=top&page=2&q=dark'],
    ['/', '/'],
  ])('goes back from %s to the same view with "All requests"', async (view, url) => {
    app = await RealApp.open(view);
    await app.answer('GET /api/requests', requestPage([feedbackRequest()]));
    // Another page in between changes nothing.
    await app.press('Preferences', '.menu');
    await app.router.navigateByUrl('/requests/r1');
    await app.answer(ONE, feedbackRequest());
    await app.answer(COMMENTS, commentPage([]));
    await app.press('All requests');
    expect(app.router.url).toBe(url);
  });

  it('goes to the plain board with "All requests" when it was not open yet', async () => {
    await open();
    await app.press('All requests');
    expect(app.router.url).toBe('/');
  });

  it('shows everything about the request, as plain text', async () => {
    await open(
      feedbackRequest({
        title: '<b>Bold</b> title',
        description: 'Line one\n<img src=x onerror=alert(1)>',
        pinned: true,
      }),
    );
    expect(heading()).toBe('<b>Bold</b> title');
    expect(app.find('.prose')?.textContent).toBe('Line one\n<img src=x onerror=alert(1)>');
    expect(app.find('.prose img')).toBeNull();
    expect(textOf(app.find('.lead .meta'))).toBe('BMBob Miller, 3 days agoBugPinned');
    expect(app.texts('.lead .meta bdi')).toEqual(['Bob Miller', 'Bug']);
    expect(app.texts('.dl dd')).toEqual(['New', 'Bug', '2', 'now']);
    expect(app.find('.vote')?.getAttribute('aria-label')).toBe(
      'Upvote: <b>Bold</b> title, 2 votes',
    );
    expect(app.find('nav [aria-current]')?.getAttribute('aria-current')).toBe('true');
    expect(document.title).toBe('Request · FeedbackHub');
  });

  it.each([
    ['s3', 'Planned', 40, ['New', 'Planned', 'Done'], ['New'], 'Planned'],
    ['s9', 'Retired', 60, ['New', 'Planned', 'Retired', 'Done'], ['New', 'Planned'], 'Retired'],
  ])('marks the progress of status %s', async (id, name, progress, steps, past, now) => {
    await open(feedbackRequest({ status: { id, name, nameAr: null, color: 'blue', progress } }));
    expect(app.texts('.track li')).toEqual(steps);
    expect(app.texts('.track bdi')).toEqual(steps);
    expect(app.texts('.track .past')).toEqual(past);
    expect(app.texts('.track [aria-current="step"]')).toEqual([now]);
  });

  it('says the Arabic names on the Arabic page, and the English one where there is none', async () => {
    await open(
      feedbackRequest({
        status: { id: 's9', name: 'Retired', nameAr: null, color: 'blue', progress: 60 },
      }),
    );
    await app.speak('ar');
    expect(app.texts('.track li')).toEqual(['جديد', 'مخطط له', 'Retired', 'مكتمل']);
    expect(app.texts('.lead .meta bdi')).toEqual(['Bob Miller', 'خطأ']);
    expect(app.texts('.dl dd').slice(0, 2)).toEqual(['Retired', 'خطأ']);
  });

  it('says the Arabic name of a request that is closed without work', async () => {
    await open(feedbackRequest({ status: { ...statuses[3] } }));
    await app.speak('ar');
    expect(app.texts('app-progress .stat bdi')).toEqual(['مرفوض']);
    expect(app.texts('.dl dd')[0]).toBe('مرفوض');
  });

  it('explains a request that is closed without work', async () => {
    await open(
      feedbackRequest({
        status: { id: 's6', name: 'Declined', nameAr: 'مرفوض', color: 'grey', progress: null },
      }),
    );
    expect(app.find('.track')).toBeNull();
    expect(textOf(app.find('app-progress'))).toContain('Declined');
    expect(textOf(app.find('app-progress'))).toContain('decided not to work on this');
  });

  it('says that a request is gone', async () => {
    app = await RealApp.open('/requests/r1');
    await app.fail(ONE, 404, 'not_found');
    expect(heading()).toBe('This request is gone');
    expect(app.toasts).toEqual([]);
    await app.press('Back to the board');
    expect(app.router.url).toBe('/');
    await app.answerBoard();
  });

  it('tries again after an error, and the focus goes to the title', async () => {
    app = await RealApp.open('/requests/r1');
    await app.fail(ONE, 500);
    expect(heading()).toBe('The request did not load');
    await app.press('Try again');
    await app.fail(ONE, 500);
    expect(app.toasts).toHaveLength(1);
    expect(app.focused).toBe('Try again');
    await app.press('Try again');
    await app.answer(ONE, feedbackRequest());
    expect(app.focused).toBe('Dark mode for the reports');
  });

  it.each([
    ['somebody else', feedbackRequest(), 0],
    ['nobody', feedbackRequest({ author: null }), 0],
    ['the author', feedbackRequest({ author: ALICE }), 2],
  ])('shows edit and delete to the author only: %s', async (_name, request, buttons) => {
    await open(request);
    expect(app.all('.own button')).toHaveLength(buttons);
  });

  describe('edit', () => {
    it('starts with the text, saves it, and gives the focus back', async () => {
      await openMine();
      await app.press('Edit');
      expect(document.activeElement).toBe(field('title'));
      expect(field('title')?.value).toBe('Dark mode for the reports');
      expect(field('description')?.value).toBe('The reports are hard on the eyes in the evening.');
      expect(app.find<HTMLInputElement>('main .chips :checked')?.value).toBe('c1');

      await app.fill('main [data-field="title"]', 'Dark mode everywhere');
      app.control('Save changes').click();
      app.control('Save changes').click();
      // Not what was sent: the page shows what the API has made of it.
      const saved = feedbackRequest({
        author: ALICE,
        title: 'Dark mode everywhere',
        description: 'In every report, please.',
        category: { id: 'c2', name: 'Feature', nameAr: 'ميزة' },
        updatedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
      });
      const { request } = await app.answer(SAVE, saved);
      expect(request.body).toEqual({ title: 'Dark mode everywhere' });
      expect(heading()).toBe('Dark mode everywhere');
      expect(textOf(app.find('.prose'))).toBe('In every report, please.');
      expect(app.texts('.dl dd')).toEqual(['New', 'Feature', '2', '5 days ago']);
      expect(app.toasts).toEqual(['Changes saved']);
      expect(app.focused).toBe('Edit');
      await app.expectNoCall();
    });

    it('is saved also when the user leaves meanwhile, and the board shows it', async () => {
      await openMine();
      await app.press('Edit');
      await app.fill('main [data-field="title"]', 'A better title');
      await app.press('Save changes');
      await app.press('Board');
      await app.answerBoard(requestPage([feedbackRequest({ author: ALICE })]));
      const saved = feedbackRequest({ author: ALICE, title: 'A better title' });
      await app.answer(SAVE, saved);
      expect(app.toasts).toEqual(['Changes saved']);
      await app.answerBoard(requestPage([saved]));
      expect(app.texts('.item h3')).toEqual(['A better title']);
    });

    it.each(['before', 'after'])(
      'is on the page that the user opens again, with an old answer %s the save',
      async (moment) => {
        const old = feedbackRequest({ author: ALICE });
        await openMine();
        await app.press('Edit');
        await app.fill('main [data-field="title"]', 'A better title');
        await app.press('Save changes');
        await app.press('Board');
        await app.answerBoard(requestPage([old]));
        await app.press('Dark mode for the reports', '.item');
        const saved = { ...old, title: 'A better title' };
        if (moment === 'before') {
          await app.answer(ONE, old);
          await app.answer(SAVE, saved);
        } else {
          const late = await app.call(ONE);
          await app.answer(SAVE, saved);
          expect(late.cancelled).toBe(true);
          await app.answer(ONE, saved);
        }
        await app.answer(COMMENTS, commentPage([]));
        expect(heading()).toBe('A better title');
        await app.expectNoCall();
      },
    );

    it('does not undo an earlier edit that is still being saved', async () => {
      const old = feedbackRequest({ author: ALICE });
      await openMine();
      await app.press('Edit');
      await app.fill('main [data-field="title"]', 'A better title');
      await app.press('Save changes');
      await app.press('Board');
      await app.answerBoard(requestPage([old]));
      await app.press('Dark mode for the reports', '.item');
      await app.answer(ONE, old);
      await app.answer(COMMENTS, commentPage([]));
      await app.press('Edit');
      const description = 'A description that is better too.';
      await app.fill('main [data-field="description"]', description);
      await app.press('Save changes');
      // One after the other, and the second one knows nothing about the title.
      const first = await app.answer(SAVE, { ...old, title: 'A better title' });
      expect(first.request.body).toEqual({ title: 'A better title' });
      const second = await app.answer(SAVE, { ...old, title: 'A better title', description });
      expect(second.request.body).toEqual({ description });
      expect(heading()).toBe('A better title');
      expect(textOf(app.find('.prose'))).toBe(description);
      expect(app.focused).toBe('Edit');
    });

    it('sends nothing when nothing has changed', async () => {
      await openMine();
      await app.press('Edit');
      await app.press('Save changes');
      expect(field('title')).toBeNull();
      expect(app.focused).toBe('Edit');
      expect(app.toasts).toEqual([]);
      await app.expectNoCall();
    });

    it('says that it failed also when the user has left', async () => {
      await openMine();
      await app.press('Edit');
      await app.fill('main [data-field="title"]', 'A better title');
      await app.press('Save changes');
      await app.press('Board');
      await app.answerBoard();
      await app.fail(SAVE, 503);
      expect(app.toasts).toEqual(['Your changes to the request were not saved.']);
      await app.expectNoCall();
    });

    it('does not take over a vote that is newer than the save', async () => {
      await openMine();
      await app.press('Edit');
      await app.fill('main [data-field="title"]', 'A better title');
      await app.press('Save changes');
      app.find('.vote')!.click();
      await app.answer('PUT /api/requests/r1/vote', { voteCount: 3, hasVoted: true });
      await app.answer(SAVE, feedbackRequest({ author: ALICE, title: 'A better title' }));
      expect(heading()).toBe('A better title');
      expect(app.find('.vote')?.getAttribute('aria-pressed')).toBe('true');
      expect(app.texts('.dl dd')[2]).toBe('3');
    });

    it('checks the fields as the dialog does, and shows an error in the form', async () => {
      await openMine();
      await app.press('Edit');
      await app.fill('main [data-field="description"]', 'Too short');
      await app.press('Save changes');
      expect(document.activeElement).toBe(field('description'));
      await app.expectNoCall();
      await app.fill('main [data-field="description"]', 'Now it is long enough.');
      await app.press('Save changes');
      await app.fail(SAVE, 403, 'forbidden');
      expect(textOf(app.find('main [role="alert"]'))).toBe('You are not allowed to do this.');
      expect(field('description')?.value).toBe('Now it is long enough.');
      await app.press('Cancel', 'main app-request-form');
      expect(textOf(app.find('.prose'))).toBe('The reports are hard on the eyes in the evening.');
      expect(app.focused).toBe('Edit');
    });

    it('keeps a retired category as a choice', async () => {
      const category = { id: 'c9', name: 'Old one', nameAr: null };
      await open(feedbackRequest({ author: ALICE, category }));
      await app.press('Edit');
      expect(app.texts('main .chips label')).toEqual(['Bug', 'Old one']);
      expect(app.find<HTMLInputElement>('main .chips :checked')?.value).toBe('c9');
    });
  });

  describe('delete', () => {
    const question = () => app.find<HTMLDialogElement>('.page > app-confirm dialog');

    it('asks first', async () => {
      await openMine();
      await app.press('Delete');
      expect(question()?.open).toBe(true);
      expect(app.focused).toBe('Cancel');
      await app.press('Cancel', '.page > app-confirm');
      expect(question()?.open).toBe(false);
      expect(app.focused).toBe('Delete');
      await app.expectNoCall();
    });

    it('deletes once and goes to the board', async () => {
      await openMine();
      await app.press('Delete');
      app.control('Delete request').click();
      app.control('Delete request').click();
      await app.settled();
      app.control('Delete request').click();
      await app.answer(DELETE, null, 204);
      expect(app.router.url).toBe('/');
      expect(app.toasts).toEqual(['Request deleted']);
      await app.answerBoard();
      expect(app.focused).toBe('What should we build next?');
      await app.expectNoCall();
    });

    it('cannot be hidden with Escape, from the moment of the click', async () => {
      await openMine();
      await app.press('Delete');
      expect(app.escape()).toBe(false);
      app.control('Delete request', '.page > app-confirm').click();
      expect(app.escape()).toBe(true);
      await app.fail(DELETE, 503);
      expect(app.escape()).toBe(false);
    });

    it('goes on when the user leaves with "back" meanwhile', async () => {
      await openMine();
      await app.press('Delete');
      await app.press('Delete request');
      expect(app.find('.page > app-confirm dialog')?.getAttribute('closedby')).toBe('none');
      await app.router.navigateByUrl('/?mine=true');
      await app.answerBoard();
      await app.answer(DELETE, null, 204);
      expect(app.toasts).toEqual(['Request deleted']);
      expect(app.router.url).toBe('/?mine=true');
      await app.answerBoard();
    });

    it('closes the question and says why when it fails', async () => {
      await openMine();
      await app.press('Delete');
      await app.press('Delete request');
      await app.fail(DELETE, 500);
      expect(question()?.open).toBe(false);
      expect(app.toasts).toEqual(['Something went wrong on our side. Try again in a moment.']);
      expect(app.focused).toBe('Delete');
      expect(heading()).toBe('Dark mode for the reports');
    });
  });

  describe('when somebody else has deleted the request', () => {
    async function expectGone() {
      expect(heading()).toBe('This request is gone');
      expect(app.focused).toBe('This request is gone');
      await app.press('Back to the board');
      await app.answerBoard();
    }

    it('says so after a vote', async () => {
      await open();
      app.find('.vote')!.focus();
      app.find('.vote')!.click();
      await app.fail('PUT /api/requests/r1/vote', 404, 'not_found');
      await expectGone();
    });

    it.each([
      ['delete', 'DELETE /api/comments/k2'],
      ['edit', 'PATCH /api/comments/k2'],
    ])('says so when the user wants to %s a comment', async (what, call) => {
      app = await RealApp.open('/requests/r1');
      await app.answer(ONE, feedbackRequest());
      await app.answer(COMMENTS, commentPage([comment({ id: 'k2', author: ALICE })]));
      if (what === 'delete') {
        await app.press('Delete this comment');
        await app.press('Delete comment');
      } else {
        await app.press('Edit this comment');
        await app.fill('#comment-edit', 'Better');
        await app.press('Save');
      }
      await app.fail(call, 404, 'not_found');
      await app.fail(COMMENTS, 404, 'not_found');
      expect(app.toasts).toEqual(['This does not exist any more.']);
      await expectGone();
    });

    it('says so after an edit, and that the edit is lost', async () => {
      await openMine();
      await app.press('Edit');
      await app.fill('main [data-field="title"]', 'A better title');
      await app.press('Save changes');
      await app.fail(SAVE, 404, 'not_found');
      expect(app.toasts).toEqual(['Your changes to the request were not saved.']);
      await expectGone();
    });

    it('says so after a delete', async () => {
      await openMine();
      await app.press('Delete');
      await app.press('Delete request');
      await app.fail(DELETE, 404, 'not_found');
      expect(app.toasts).toEqual(['This does not exist any more.']);
      await expectGone();
    });

    it('says so after a change of an admin', async () => {
      await open(feedbackRequest(), ['user', 'admin']);
      app.find('#triage-status')!.focus();
      await app.fill('#triage-status', 's3', 'change');
      await app.fail('PATCH /api/admin/requests/r1', 404, 'not_found');
      await expectGone();
    });

    it('says so after a new comment', async () => {
      await open();
      await app.fill('#comment-new', 'Too late');
      await app.press('Post comment');
      await app.fail('POST /api/requests/r1/comments', 404, 'not_found');
      await expectGone();
    });

    it('says so after "Load more"', async () => {
      app = await RealApp.open('/requests/r1');
      await app.answer(ONE, feedbackRequest());
      await app.answer(COMMENTS, commentPage([comment()], { total: 2, next: 'place 1' }));
      await app.press('Load more');
      await app.fail(COMMENTS, 404, 'not_found');
      await expectGone();
    });

    it('stays when it was another request', async () => {
      await open();
      const { gone } = TestBed.inject(RequestsApi);
      const heard = vi.fn();
      gone.subscribe(heard);
      TestBed.inject(RequestsApi)
        .remove('r2')
        .subscribe({ error: () => undefined });
      await app.fail('DELETE /api/requests/r2', 404, 'not_found');
      expect(heard).toHaveBeenCalledOnce();
      expect(heading()).toBe('Dark mode for the reports');
    });
  });
});
