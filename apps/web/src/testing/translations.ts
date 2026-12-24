import { EnvironmentProviders, inject, provideAppInitializer, Provider } from '@angular/core';
import {
  provideTransloco,
  provideTranslocoMissingHandler,
  TranslocoLoader,
  TranslocoMissingHandler,
  TranslocoService,
} from '@jsverse/transloco';
import en from '../app/i18n/en.json';

// A second language with one text of its own, to see that a change of language arrives.
const ar = { ...en, board: { ...en.board, title: 'اللوحة' } };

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
    provideAppInitializer(() => inject(TranslocoService).load('en')),
  ];
}
