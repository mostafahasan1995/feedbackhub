import { RealApp, textOf } from '../../testing/real-app';
import { ALICE, commentPage, feedbackRequest, requestPage } from '../../testing/requests';

const SIMILAR = 'GET /api/requests/similar';
const found = [
  { id: 'r7', title: 'Dark mode', voteCount: 3 },
  { id: 'r8', title: '{{title}} <b>x</b>', voteCount: 1 },
];

describe('Similar requests', () => {
  let app: RealApp;

  async function open(similarRequests = true) {
    app = await RealApp.open('/', { data: { features: { similarRequests } } });
    await app.answer('GET /api/requests', requestPage([]));
    await app.press('New request', '.top');
  }
  const type = (title: string) => app.fill('dialog [data-field="title"]', title);
  const box = () => app.find('dialog .dupe');
  /** Longer than the app waits after the last letter. */
  const pause = () => new Promise((resolve) => setTimeout(resolve, 350));

  it('shows links to them while the title is written', async () => {
    await open();
    await type(' dark ');
    const { request } = await app.answer(SIMILAR, found);
    expect(request.params.get('title')).toBe('dark');
    expect(textOf(box()!.querySelector('b'))).toBe('Someone may have asked already');
    expect(app.texts('dialog .dupe a')).toEqual([
      'Dark mode (opens in a new tab)',
      '{{title}} <b>x</b> (opens in a new tab)',
    ]);
    expect(app.texts('dialog .dupe a bdi')).toEqual(found.map(({ title }) => title));
    expect(app.texts('dialog .dupe a + span')).toEqual(['3 votes', '1 vote']);
    const [link] = app.all('dialog .dupe a');
    expect(link.getAttribute('href')).toBe('/requests/r7');
    // The text of the form stays.
    expect(link.getAttribute('target')).toBe('_blank');
    expect(box()!.closest('[role="status"]')).toBeTruthy();
  });

  it('asks once when the user stops, and not before three letters', async () => {
    await open();
    await type('d');
    await type('da ');
    await pause();
    await app.expectNoCall();
    for (const text of ['dar', 'dark', 'dark m']) await type(text);
    const { request } = await app.answer(SIMILAR, found);
    expect(request.params.get('title')).toBe('dark m');
    await type('da');
    expect(box()).toBeNull();
    await pause();
    await app.expectNoCall();
  });

  it('does not show an answer for an older title', async () => {
    await open();
    await type('dark');
    const old = await app.call(SIMILAR);
    await type('light');
    expect(old.cancelled).toBe(true);
    await app.answer(SIMILAR, []);
    expect(box()).toBeNull();
  });

  it('stops when the dialog closes', async () => {
    await open();
    await type('dark');
    await app.press('Cancel', 'app-new-request');
    await pause();
    await app.expectNoCall();

    await app.press('New request', '.top');
    await type('light');
    const running = await app.call(SIMILAR);
    await app.press('Cancel', 'app-new-request');
    // The browser tells the page a moment later that the dialog is closed.
    await vi.waitFor(() => expect(running.cancelled).toBe(true));
  });

  it('stays away in silence when the call fails', async () => {
    await open();
    await type('dark');
    await app.fail(SIMILAR, 500);
    expect(box()).toBeNull();
    expect(app.toasts).toEqual([]);
  });

  it('asks nothing while the flag is off', async () => {
    await open(false);
    await type('dark mode');
    await pause();
    await app.expectNoCall();
    expect(box()).toBeNull();
  });

  it('is not there when a request is edited', async () => {
    app = await RealApp.open('/requests/r1');
    await app.answer('GET /api/requests/r1', feedbackRequest({ author: ALICE }));
    await app.answer('GET /api/requests/r1/comments', commentPage([]));
    await app.press('Edit');
    await app.fill('[data-field="title"]', 'dark mode for all');
    await pause();
    await app.expectNoCall();
  });
});
