import { EnvironmentProviders, inject, provideAppInitializer, Provider } from '@angular/core';
import {
  provideTransloco,
  provideTranslocoMissingHandler,
  TranslocoLoader,
  TranslocoMissingHandler,
  TranslocoService,
} from '@jsverse/transloco';
import { forkJoin } from 'rxjs';
import ar from '../app/i18n/ar.json';
import en from '../app/i18n/en.json';

class TestLoader implements TranslocoLoader {
  getTranslation = async (lang: string) => (lang === 'en' ? en : ar);
}

class FailOnMissing implements TranslocoMissingHandler {
  handle(key: string): never {
    throw new Error(`No text for "${key}"`);
  }
}

/** The real texts. A key that does not exist fails the test. */
export function provideTestTranslations(): (Provider | EnvironmentProviders)[] {
  return [
    provideTransloco({
      config: { availableLangs: ['en', 'ar'], defaultLang: 'en', reRenderOnLangChange: true },
      loader: TestLoader,
    }),
    provideTranslocoMissingHandler(FailOnMissing),
    provideAppInitializer(() => {
      const transloco = inject(TranslocoService);
      return forkJoin([transloco.load('en'), transloco.load('ar')]);
    }),
  ];
}
