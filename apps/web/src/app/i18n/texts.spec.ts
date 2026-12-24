import ar from './ar.json';
import en from './en.json';

interface Texts {
  [key: string]: string | Texts;
}

/** Holds one text for each plural form of the language. */
const isPlural = (value: string | Texts): value is Record<string, string> =>
  typeof value === 'object' && 'other' in value;

/** Each key with its text, or with its texts for the plural forms. */
function flat(texts: Texts, path = ''): [string, string | Record<string, string>][] {
  return Object.entries(texts).flatMap(([key, value]) =>
    typeof value === 'string' || isPlural(value)
      ? [[path + key, value] as [string, string]]
      : flat(value, `${path}${key}.`),
  );
}

const placeholders = (text: string) =>
  [...text.matchAll(/{{\s*(\w+)\s*}}/g)].map(([, name]) => name).sort();

const languages = { en, ar } as Record<string, Texts>;
const keys = (language: string) => flat(languages[language]).map(([key]) => key);

describe('The texts', () => {
  it('has the same keys in every language', () => {
    expect(keys('ar').sort()).toEqual(keys('en').sort());
  });

  describe.each(Object.keys(languages))('in "%s"', (language) => {
    const texts = flat(languages[language]);
    const english = new Map(flat(en));

    it('are never empty', () => {
      const all = texts.flatMap(([key, value]) =>
        typeof value === 'string' ? [[key, value]] : Object.values(value).map((v) => [key, v]),
      );
      expect(all.filter(([, text]) => !text.trim())).toEqual([]);
    });

    it('have the placeholders of the English ones', () => {
      for (const [key, value] of texts) {
        const other = english.get(key)!;
        if (typeof value === 'string')
          expect(placeholders(value), key).toEqual(placeholders(other as string));
        // "One request" needs no number. A form for many numbers does.
        else
          for (const [form, text] of Object.entries(value))
            if (!['zero', 'one', 'two'].includes(form))
              expect(placeholders(text), `${key}.${form}`).toEqual(['count']);
      }
    });

    it('have a form for every number', () => {
      const forms = new Intl.PluralRules(language).resolvedOptions().pluralCategories.sort();
      for (const [key, value] of texts)
        if (typeof value !== 'string') expect(Object.keys(value).sort(), key).toEqual(forms);
    });
  });
});
