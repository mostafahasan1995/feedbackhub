import { reducedMotion } from '../../testing/browser';
import { RealApp } from '../../testing/real-app';
import { commentPage, feedbackRequest, requestPage } from '../../testing/requests';

const PUT = 'PUT /api/requests/r1/vote';
const DELETE = 'DELETE /api/requests/r1/vote';

describe('Votes', () => {
  let app: RealApp;

  const button = () => app.find<HTMLButtonElement>('main .vote')!;
  const shown = () => [app.texts('main .vote i')[0], button().getAttribute('aria-pressed')];
  const press = async () => {
    button().focus();
    button().click();
    await app.settled();
  };

  /** Bob's request with 2 votes, on the board and in the chart. */
  async function openBoard(hasVoted = false) {
    const items = [feedbackRequest({ hasVoted }), feedbackRequest({ id: 'r2', title: 'Second' })];
    app = await RealApp.open('/?sort=top', { open: items });
    await app.answer('GET /api/requests', requestPage(items));
  }

  it('shows the vote at once, on the row and in the chart, then what the API says', async () => {
    await openBoard();
    expect(shown()).toEqual(['2', 'false']);
    expect(button().getAttribute('aria-label')).toBe('Upvote: Dark mode for the reports, 2 votes');
    await press();
    expect(shown()).toEqual(['3', 'true']);
    expect(app.texts('.col b')).toEqual(['3', '2']);
    expect(app.all('.col')[0].classList).toContain('mine');

    await app.answer(PUT, { voteCount: 5, hasVoted: true });
    expect(shown()).toEqual(['5', 'true']);
    expect(app.texts('.col b')).toEqual(['5', '2']);
    expect(app.texts('main .vote i')).toEqual(['5', '2']);
    expect(document.activeElement).toBe(button());
    // Not even in "Most voted" does the list load again.
    await app.expectNoCall();
  });

  it('goes back and says why when the call fails', async () => {
    await openBoard();
    await press();
    await app.fail(PUT, 500);
    expect(shown()).toEqual(['2', 'false']);
    expect(app.texts('.col b')).toEqual(['2', '2']);
    expect(app.toasts).toEqual(['Something went wrong on our side. Try again in a moment.']);
    expect(document.activeElement).toBe(button());
    // The next press starts again.
    await press();
    await app.answer(PUT, { voteCount: 3, hasVoted: true });
    expect(shown()).toEqual(['3', 'true']);
  });

  it('takes the vote back, also when that fails', async () => {
    await openBoard(true);
    await press();
    expect(shown()).toEqual(['1', 'false']);
    await app.fail(DELETE, 503);
    expect(shown()).toEqual(['2', 'true']);
    await press();
    await app.answer(DELETE, { voteCount: 1, hasVoted: false });
    expect(shown()).toEqual(['1', 'false']);
  });

  it('sends one call at a time, and ends with what the user pressed last', async () => {
    await openBoard();
    await press();
    await press();
    expect(shown()).toEqual(['2', 'false']);
    await app.answer(PUT, { voteCount: 3, hasVoted: true });
    // The answer is old already, so the screen does not flicker.
    expect(shown()).toEqual(['2', 'false']);
    await app.answer(DELETE, { voteCount: 2, hasVoted: false });
    expect(shown()).toEqual(['2', 'false']);

    await press();
    await press();
    await press();
    await app.answer(PUT, { voteCount: 3, hasVoted: true });
    expect(shown()).toEqual(['3', 'true']);
    await app.expectNoCall();
  });

  it('works on the request page, and survives leaving it', async () => {
    app = await RealApp.open('/requests/r1');
    await app.answer('GET /api/requests/r1', feedbackRequest());
    await app.answer('GET /api/requests/r1/comments', commentPage([]));
    await press();
    expect(shown()).toEqual(['3', 'true']);
    expect(app.texts('.dl dd')[2]).toBe('3');
    await app.press('Board');
    // Both answers left the server before the vote was there.
    const old = requestPage([feedbackRequest()]);
    await app.answerBoard(old, old);
    expect([shown(), app.texts('.col b')]).toEqual([['3', 'true'], ['3']]);
    await app.answer(PUT, { voteCount: 5, hasVoted: true });
    expect([shown(), app.texts('.col b')]).toEqual([['5', 'true'], ['5']]);
  });

  it.each(['before', 'after'])(
    'stays when an older list arrives %s the vote is saved',
    async (moment) => {
      await openBoard();
      const old = requestPage([feedbackRequest()]);
      await app.press('Bug', '.rail');
      await press();
      if (moment === 'before') {
        await app.answer('GET /api/requests', old);
        expect(shown()).toEqual(['3', 'true']);
      }
      await app.answer(PUT, { voteCount: 3, hasVoted: true });
      if (moment === 'after') await app.answer('GET /api/requests', old);
      expect(shown()).toEqual(['3', 'true']);

      // A list that was asked for later knows better.
      await app.press('Any category', '.rail');
      const now = feedbackRequest({ voteCount: 7, hasVoted: false });
      await app.answer('GET /api/requests', requestPage([now]));
      expect(shown()).toEqual(['7', 'false']);
    },
  );

  it('is on the page that the user opens meanwhile, and goes back there when it fails', async () => {
    await openBoard();
    await press();
    await app.press('Dark mode for the reports', '.item');
    await app.answer('GET /api/requests/r1', feedbackRequest());
    await app.answer('GET /api/requests/r1/comments', commentPage([]));
    expect(shown()).toEqual(['3', 'true']);
    await app.fail(PUT, 503);
    expect(shown()).toEqual(['2', 'false']);
  });

  it.each(['before', 'after'])(
    'that fails does not hide a list that knows better and arrives %s the error',
    async (moment) => {
      await openBoard();
      await app.press('Bug', '.rail');
      await press();
      // The gateway gave up, but the API saved the vote, and somebody else voted too.
      const now = requestPage([feedbackRequest({ voteCount: 4, hasVoted: true })]);
      if (moment === 'before') await app.answer('GET /api/requests', now);
      await app.fail(PUT, 504);
      if (moment === 'after') await app.answer('GET /api/requests', now);
      expect(shown()).toEqual(['4', 'true']);
    },
  );

  it('that fails goes back to the last saved one, not to an older list', async () => {
    await openBoard();
    const old = requestPage([feedbackRequest()]);
    await app.press('Bug', '.rail');
    await press();
    await app.answer(PUT, { voteCount: 3, hasVoted: true });
    await press();
    await app.fail(DELETE, 503);
    expect(shown()).toEqual(['3', 'true']);
    await app.answer('GET /api/requests', old);
    expect(shown()).toEqual(['3', 'true']);
  });

  it('that fails after an older list has arrived goes back to the last saved one', async () => {
    await openBoard();
    await app.press('Bug', '.rail');
    await press();
    await app.answer(PUT, { voteCount: 3, hasVoted: true });
    await press();
    // This list left before the vote was saved.
    await app.answer('GET /api/requests', requestPage([feedbackRequest()]));
    expect(shown()).toEqual(['2', 'false']);
    await app.fail(DELETE, 503);
    expect(shown()).toEqual(['3', 'true']);
  });

  it('pressed twice: the first is saved, the second fails, and the first stays', async () => {
    await openBoard();
    await press();
    await press();
    await app.answer(PUT, { voteCount: 3, hasVoted: true });
    await app.fail(DELETE, 503);
    expect(shown()).toEqual(['3', 'true']);
  });

  it('hops and rolls the number, but not when the device asks for less motion', async () => {
    const animate = vi.spyOn(Element.prototype, 'animate').mockReturnValue({} as Animation);
    const animated = () =>
      animate.mock.contexts.map((element) => (element as Element).textContent.trim());
    await openBoard();
    await press();
    expect(animated()).toEqual([]);
    await app.answer(PUT, { voteCount: 3, hasVoted: true });

    reducedMotion.on = false;
    await press();
    reducedMotion.on = true;
    // The button with both numbers in it by now, the new number, the old one.
    const own = animate.mock.contexts.filter((element) => button().contains(element as Node));
    expect(own.map((element) => (element as Element).tagName)).toEqual(['BUTTON', 'I', 'I']);
    expect(app.texts('main .vote:first-child i').slice(0, 2)).toEqual(['2', '3']);
    animate.mockRestore();
  });
});
