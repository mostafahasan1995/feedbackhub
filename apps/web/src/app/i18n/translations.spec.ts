import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TRANSLOCO_LOADER, TranslocoService } from '@jsverse/transloco';
import { RealApp, textOf } from '../../testing/real-app';
import { commentPage, feedbackRequest, requestPage } from '../../testing/requests';
import en from './en.json';
import { provideTranslations } from './translations';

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
    await app.answer('GET /api/requests/r1/comments', commentPage([]));
  });

  it.each(['{{name}}', '{{when}}'])('stays as it is in a name: %s', async (displayName) => {
    const app = await RealApp.open('/');
    const author = { id: 'u9', displayName };
    await app.answer('GET /api/requests', requestPage([feedbackRequest({ author })]));
    expect(textOf(app.find('.item app-byline'))).toBe(`${displayName}, 3 days ago`);
  });
});

describe('A start in Arabic', () => {
  const html = document.documentElement;
  const page = () => [html.lang, html.dir, TestBed.inject(TranslocoService).getActiveLang()];

  /** `theme-init.js` has already put the remembered language on the page. */
  async function start(arabic: () => Promise<object>) {
    [html.lang, html.dir] = ['ar', 'rtl'];
    const getTranslation = (lang: string) => (lang === 'ar' ? arabic() : Promise.resolve(en));
    TestBed.configureTestingModule({
      providers: [
        provideTranslations(),
        { provide: TRANSLOCO_LOADER, useValue: { getTranslation } },
      ],
    });
    await TestBed.inject(ApplicationInitStatus).donePromise;
  }
  afterEach(() => {
    [html.lang, html.dir] = ['en', ''];
    vi.restoreAllMocks();
  });

  it('is in Arabic when its texts are there', async () => {
    await start(async () => ({ 'shell.skip': 'إلى المحتوى' }));
    expect(page()).toEqual(['ar', 'rtl', 'ar']);
  });

  it('is in English, and says so, when they do not come', async () => {
    vi.spyOn(console, 'error').mockReturnValue();
    await start(() => Promise.reject(new Error('offline')));
    expect(page()).toEqual(['en', 'ltr', 'en']);
  });
});
