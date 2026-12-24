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

  apply(theme: Theme, wanted: string): void {
    const language = this.transloco.isLang(wanted) ? wanted : 'en';

    if (theme === 'system') this.html.removeAttribute('data-mode');
    else this.html.dataset['mode'] = theme;
    this.html.lang = language;
    this.html.dir = language === 'ar' ? 'rtl' : 'ltr';
    this.transloco.setActiveLang(language);

    try {
      localStorage.setItem('feedbackhub.appearance', JSON.stringify({ theme, language }));
    } catch {
      // The browser blocks storage. Then the page starts in the device's theme.
    }
  }
}
