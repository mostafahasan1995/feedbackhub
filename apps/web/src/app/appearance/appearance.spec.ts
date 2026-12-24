import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { provideTestTranslations } from '../../testing/translations';
import themeInit from '../../../public/theme-init.js' with { loader: 'text' };
import { Appearance } from './appearance';

const html = document.documentElement;
/** What index.html does before the first paint. */
const runThemeInit = () => new Function(themeInit)();
const reset = () => {
  html.removeAttribute('data-mode');
  html.lang = 'en';
  html.dir = '';
};

describe('Appearance', () => {
  let appearance: Appearance;

  beforeEach(() => {
    localStorage.clear();
    reset();
    TestBed.configureTestingModule({ providers: [provideTestTranslations()] });
    appearance = TestBed.inject(Appearance);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    reset();
  });

  it.each(['light', 'dark'] as const)('sets the theme %s', (theme) => {
    appearance.apply(theme, 'en');
    expect(html.dataset['mode']).toBe(theme);
  });

  it('follows the device for "system"', () => {
    appearance.apply('dark', 'en');
    appearance.apply('system', 'en');
    expect(html.hasAttribute('data-mode')).toBe(false);
  });

  it('sets language and direction', () => {
    appearance.apply('system', 'ar');
    expect([html.lang, html.dir]).toEqual(['ar', 'rtl']);
    expect(TestBed.inject(TranslocoService).getActiveLang()).toBe('ar');
    appearance.apply('system', 'en');
    expect([html.lang, html.dir]).toEqual(['en', 'ltr']);
  });

  it('stays in English for a language without a file', () => {
    TestBed.inject(TranslocoService).setAvailableLangs(['en']);
    appearance.apply('system', 'ar');
    expect([html.lang, html.dir]).toEqual(['en', 'ltr']);
  });

  it.each([
    ['dark', 'ar'],
    ['light', 'en'],
    ['system', 'en'],
  ] as const)('theme-init.js brings back %s and %s after a reload', (theme, language) => {
    appearance.apply(theme, language);
    const before = [html.dataset['mode'], html.lang, html.dir];
    reset();
    runThemeInit();
    expect([html.dataset['mode'], html.lang, html.dir]).toEqual(before);
  });

  it.each(['not json', '{"theme":"evil","language":"<b>"}', 'null'])(
    'theme-init.js ignores the broken cache %s',
    (cached) => {
      localStorage.setItem('feedbackhub.appearance', cached);
      runThemeInit();
      expect(html.hasAttribute('data-mode')).toBe(false);
      expect(html.lang).toBe('en');
    },
  );

  it('works without storage', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    appearance.apply('dark', 'en');
    expect(html.dataset['mode']).toBe('dark');
  });
});
