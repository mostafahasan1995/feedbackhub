import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { RealApp } from '../../testing/real-app';
import { RequestsApi } from '../requests/requests-api';
import { commentPage, feedbackRequest, manyRequests, requestPage } from '../../testing/requests';

const LIST = 'GET /api/requests';

/** jsdom draws nothing, so the height of the page and the place are made up here. */
describe('The place on the page', () => {
  let app: RealApp;
  let top = 0;
  let height = 0;
  let moves: number[];

  beforeEach(async () => {
    app = await RealApp.open('/');
    await app.answer(LIST, requestPage(manyRequests(3)));
    top = 0;
    height = 1000;
    moves = [];
    vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => top);
    window.scrollTo = ((_left: number, y: number) => {
      top = Math.min(y, height);
      moves.push(top);
    }) as typeof window.scrollTo;
  });
  afterEach(() => vi.restoreAllMocks());

  /** From the board to a request and back. The lists do not have their answers yet. */
  async function thereAndBack() {
    top = 700;
    await app.press('Request number 1');
    await app.answer('GET /api/requests/r1', feedbackRequest());
    await app.answer('GET /api/requests/r1/comments', commentPage([]));
    expect(top).toBe(0);
    height = 300;
    const here = app.router.url;
    TestBed.inject(Location).back();
    await vi.waitFor(() => expect(app.router.url).not.toBe(here));
    await app.settled();
  }

  it('comes back when everything is there, also what comes last', async () => {
    await thereAndBack();
    expect(top).toBe(300);
    height = 600;
    await app.answer(LIST, requestPage(manyRequests(3)));
    // The chart above the list is missing.
    height = 1000;
    await app.answer(LIST, requestPage(manyRequests(3)), 200, (r) => r.params.has('open'));
    expect(top).toBe(700);
    expect(app.focused).toBe('What should we build next?');
  });

  it.each(['wheel', 'touchstart', 'pointerdown', 'keydown'])(
    'does not change any more after a %s of the user',
    async (type) => {
      await thereAndBack();
      window.dispatchEvent(new Event(type));
      top = 50;
      height = 1000;
      await app.answerBoard();
      expect(top).toBe(50);
    },
  );

  // On a Mac these keys scroll to the end of the page, or by a part of it.
  it.each([
    { key: 'ArrowUp', metaKey: true },
    { key: 'ArrowDown', altKey: true },
  ])('does not change any more after the keys %o', async (keys) => {
    await thereAndBack();
    window.dispatchEvent(new KeyboardEvent('keydown', keys));
    top = 50;
    height = 1000;
    await app.answerBoard();
    expect(top).toBe(50);
  });

  it.each([
    ['at once', undefined],
    ['with the keys Alt and Right', { key: 'ArrowRight', altKey: true }],
  ])('is not lost when the user leaves %s, before it is reached', async (_how, keys) => {
    await thereAndBack();
    expect(top).toBe(300);
    if (keys) window.dispatchEvent(new KeyboardEvent('keydown', keys));
    for (const step of ['forward', 'back'] as const) {
      const here = app.router.url;
      TestBed.inject(Location)[step]();
      await vi.waitFor(() => expect(app.router.url).not.toBe(here));
      await app.settled();
    }
    height = 1000;
    // The calls of the pages that were left are cancelled. The one for the chart goes on.
    for (const call of app.backend.match(() => true))
      if (!call.cancelled) call.flush(requestPage(manyRequests(3)));
    await app.settled();
    expect(top).toBe(700);
  });

  it('stays where the user is when the page loads something later', async () => {
    await thereAndBack();
    height = 1000;
    await app.answerBoard(requestPage(manyRequests(3)));
    expect(top).toBe(700);
    moves = [];
    top = 100;
    // A change that was still being saved: the board loads again, without a new address.
    TestBed.inject(RequestsApi).remove('r9').subscribe();
    await app.answer('DELETE /api/requests/r9', null, 204);
    await app.answerBoard(requestPage(manyRequests(2)));
    expect(moves).toEqual([]);
  });

  it('is the top when the browser refuses to store anything', async () => {
    const refuse = () => {
      throw new DOMException('refused', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
    await thereAndBack();
    height = 1000;
    await app.answerBoard();
    expect(top).toBe(0);
  });

  it('is the top for a page that is opened with a link', async () => {
    top = 700;
    await app.press('Preferences', '.menu');
    expect(top).toBe(0);
  });
});
