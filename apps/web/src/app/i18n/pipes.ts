import { inject, Pipe, PipeTransform } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

/**
 * `'board.found' | plural: 3`: the text for this number, with `{{count}}` filled in.
 * The key holds one text for each plural form of the language, and always `other`.
 */
// Not pure: the text changes with the language.
@Pipe({ name: 'plural', pure: false })
export class PluralPipe implements PipeTransform {
  private readonly transloco = inject(TranslocoService);

  transform(key: string, count: number): string {
    const language = this.transloco.activeLang();
    const form = new Intl.PluralRules(language).select(count);
    const exists = `${key}.${form}` in this.transloco.getTranslation(language);
    return this.transloco.translate(`${key}.${exists ? form : 'other'}`, { count });
  }
}

/** Arabic with the digits 1 2 3, as in the counts and in the fields of the app. */
const withOurDigits = (language: string) => `${language}-u-nu-latn`;

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "3 days ago", in words of the language and with the steps of the prototype. */
export function ago(date: string, now: number, language: string): string {
  // The clocks of the server and of this device differ: never "in 2 seconds".
  const seconds = Math.max(0, (now - Date.parse(date)) / 1000);
  const words = new Intl.RelativeTimeFormat(withOurDigits(language), { numeric: 'always' });
  if (seconds < MINUTE)
    return new Intl.RelativeTimeFormat(withOurDigits(language), { numeric: 'auto' }).format(
      0,
      'second',
    );
  if (seconds < HOUR) return words.format(-Math.floor(seconds / MINUTE), 'minute');
  if (seconds < DAY) return words.format(-Math.floor(seconds / HOUR), 'hour');
  const days = Math.floor(seconds / DAY);
  if (days < 14) return words.format(-days, 'day');
  if (days < 60) return words.format(-Math.round(days / 7), 'week');
  return words.format(-Math.round(days / 30), 'month');
}

/** "in 4 hours", never too early. */
export function inTime(seconds: number, language: string): string {
  const words = new Intl.RelativeTimeFormat(withOurDigits(language));
  return seconds < HOUR
    ? words.format(Math.ceil(seconds / MINUTE), 'minute')
    : words.format(Math.ceil(seconds / HOUR), 'hour');
}

@Pipe({ name: 'ago', pure: false })
export class AgoPipe implements PipeTransform {
  private readonly transloco = inject(TranslocoService);

  transform(date: string): string {
    return ago(date, Date.now(), this.transloco.activeLang());
  }
}

/**
 * The names that every installation starts with, as the migration `core` writes them, each with
 * the key of its text. A `Map`, so that a status called "constructor" finds nothing.
 */
const BUILT_IN: ReadonlyMap<string, string> = new Map([
  ['Bug', 'names.bug'],
  ['Feature', 'names.feature'],
  ['Improvement', 'names.improvement'],
  ['Question', 'names.question'],
  ['New', 'names.new'],
  ['Under review', 'names.underReview'],
  ['Planned', 'names.planned'],
  ['In progress', 'names.inProgress'],
  ['Done', 'names.done'],
  ['Declined', 'names.declined'],
]);

/**
 * `status.name | listName`: the name of a category or a status. A built-in name comes in the
 * language of the page. A name that an admin wrote or changed comes back as it is: it is only
 * looked up in the list above, and is never a translation key or a placeholder.
 */
// Not pure: the text changes with the language.
@Pipe({ name: 'listName', pure: false })
export class ListNamePipe implements PipeTransform {
  private readonly transloco = inject(TranslocoService);

  transform(name: string): string {
    const key = BUILT_IN.get(name);
    if (!key) return name;
    // Read here and not by `translate`: without the texts the name stays, and is never the key.
    const text: unknown = this.transloco.getTranslation(this.transloco.activeLang())[key];
    return typeof text === 'string' && text ? text : name;
  }
}
