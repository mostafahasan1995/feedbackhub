import {
  EnvironmentProviders,
  inject,
  isDevMode,
  provideAppInitializer,
  Provider,
} from '@angular/core';
import {
  DefaultTranspiler,
  provideTransloco,
  provideTranslocoTranspiler,
  TranspileParams,
  Translation,
  TranslocoLoader,
  TranslocoService,
} from '@jsverse/transloco';
import { tap } from 'rxjs';
import { Appearance } from '../appearance/appearance';

/** One entry per language. The build turns each file into a script with a hash in its name. */
const FILES: Record<string, () => Promise<{ default: Translation }>> = {
  en: () => import('./en.json'),
  ar: () => import('./ar.json'),
};

class FileLoader implements TranslocoLoader {
  async getTranslation(lang: string): Promise<Translation> {
    return (await FILES[lang]()).default;
  }
}

/**
 * Fills in each placeholder once. The one of Transloco searches its result again, with the text
 * that it has just put in: a request with the title `{{title}}` kept it busy for ever.
 */
class OnePassTranspiler extends DefaultTranspiler {
  override transpile(input: TranspileParams): unknown {
    const { value, params = {} } = input;
    if (typeof value !== 'string') return super.transpile(input);
    return value.replace(/{{([^{}]*)}}/g, (_match, name: string) => `${params[name.trim()] ?? ''}`);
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
    provideTranslocoTranspiler(OnePassTranspiler),
    // Runs beside the sign-in, so the first screen has its texts.
    provideAppInitializer(() => {
      const transloco = inject(TranslocoService);
      const appearance = inject(Appearance);
      return transloco.load(transloco.getActiveLang()).pipe(tap(() => appearance.confirm()));
    }),
  ];
}
