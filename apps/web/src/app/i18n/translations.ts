import {
  EnvironmentProviders,
  inject,
  isDevMode,
  provideAppInitializer,
  Provider,
} from '@angular/core';
import {
  provideTransloco,
  Translation,
  TranslocoLoader,
  TranslocoService,
} from '@jsverse/transloco';

/** One entry per language. The build turns each file into a script with a hash in its name. */
const FILES: Record<string, () => Promise<{ default: Translation }>> = {
  en: () => import('./en.json'),
};

class FileLoader implements TranslocoLoader {
  async getTranslation(lang: string): Promise<Translation> {
    return (await FILES[lang]()).default;
  }
}

export function provideTranslations(): (Provider | EnvironmentProviders)[] {
  return [
    provideTransloco({
      config: {
        availableLangs: Object.keys(FILES),
        // theme-init.js has already put the user's last language there.
        defaultLang: document.documentElement.lang in FILES ? document.documentElement.lang : 'en',
        fallbackLang: 'en',
        missingHandler: { useFallbackTranslation: true },
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
      },
      loader: FileLoader,
    }),
    // Runs beside the sign-in, so the first screen has its texts.
    provideAppInitializer(() => {
      const transloco = inject(TranslocoService);
      return transloco.load(transloco.getActiveLang());
    }),
  ];
}
