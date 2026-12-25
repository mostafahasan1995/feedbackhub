import { DOCUMENT, inject, Service } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { BootstrapData } from '../bootstrap/bootstrap-data';

type Theme = BootstrapData['settings']['ui.theme'];

/**
 * Puts theme and language on the page and remembers them in this browser.
 * The memory is only a hint for the first paint after a reload: public/theme-init.js reads it,
 * and the server's answer replaces it.
 */
@Service()
export class Appearance {
  private readonly html = inject(DOCUMENT).documentElement;
  private readonly transloco = inject(TranslocoService);

  /** What was asked for last. An older language can arrive after it. */
  private wanted?: { theme: Theme; language: string };

  /** The theme changes at once. The language stays until the texts of the new one are there. */
  apply(theme: Theme, language: string): void {
    const wanted = { theme, language: this.transloco.isLang(language) ? language : 'en' };
    this.wanted = wanted;

    if (theme === 'system') this.html.removeAttribute('data-mode');
    else this.html.dataset['mode'] = theme;
    if (this.hasTexts(wanted.language)) return this.speak(wanted);
    this.remember(theme, this.html.lang);
    this.transloco.load(wanted.language).subscribe({
      // When the file does not load, the page goes on in the language that it has.
      next: () => {
        if (this.wanted === wanted && this.hasTexts(wanted.language)) this.speak(wanted);
      },
      error: () => undefined,
    });
  }

  /**
   * At the start, theme-init.js has put the language from the memory on the page. When its texts did
   * not come, the page is in English, and has to say so.
   */
  confirm(): void {
    if (!this.hasTexts(this.html.lang)) this.turnTo('en');
  }

  private hasTexts(language: string): boolean {
    return Object.keys(this.transloco.getTranslation(language)).length > 0;
  }

  /** Texts, direction and the memory for the next start: all together. */
  private speak({ theme, language }: { theme: Theme; language: string }): void {
    this.turnTo(language);
    this.remember(theme, language);
  }

  private turnTo(language: string): void {
    this.html.lang = language;
    this.html.dir = language === 'ar' ? 'rtl' : 'ltr';
    this.transloco.setActiveLang(language);
  }

  private remember(theme: Theme, language: string): void {
    try {
      localStorage.setItem('feedbackhub.appearance', JSON.stringify({ theme, language }));
    } catch {
      // The browser blocks storage. Then the page starts in the device's theme.
    }
  }
}
