import { RealApp, textOf } from '../../testing/real-app';
import { feedbackRequest, requestPage } from '../../testing/requests';

/** Text of a user that looks like a part of a translation. */
const TITLES = ['{{title}}', '{{ title }} is broken', '{{votes}} for this one', '{{', '$& and $1'];

describe('Text of a user inside a translation', () => {
  beforeEach(() => {
    // An endless loop would stop the whole test run instead of failing one test.
    let rounds = 0;
    const exec = RegExp.prototype.exec;
    vi.spyOn(RegExp.prototype, 'exec').mockImplementation(function (this: RegExp, text) {
      if (this.source.includes('{{') && ++rounds > 5000) throw new Error('an endless loop');
      return exec.call(this, text);
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it.each(TITLES)('stays as it is in a title on the board: %s', async (title) => {
    const app = await RealApp.open('/');
    await app.answer('GET /api/requests', requestPage([feedbackRequest({ title })]));
    expect(app.find('.item .vote')?.getAttribute('aria-label')).toBe(`Upvote: ${title}, 2 votes`);
  });

  it.each(TITLES)('stays as it is in a title on the request page: %s', async (title) => {
    const app = await RealApp.open('/requests/r1');
    await app.answer('GET /api/requests/r1', feedbackRequest({ title }));
    expect(app.find('.vote.big')?.getAttribute('aria-label')).toBe(`Upvote: ${title}, 2 votes`);
    await app.answer('GET /api/requests/r1/comments', []);
  });

  it.each(['{{name}}', '{{when}}'])('stays as it is in a name: %s', async (displayName) => {
    const app = await RealApp.open('/');
    const author = { id: 'u9', displayName };
    await app.answer('GET /api/requests', requestPage([feedbackRequest({ author })]));
    expect(textOf(app.find('.item app-byline'))).toBe(`${displayName}, 3 days ago`);
  });
});
