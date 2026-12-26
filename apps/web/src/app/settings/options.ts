import { BootstrapData } from '../bootstrap/bootstrap-data';
import { Option } from './choice';

/** The values that a setting can have, for the admin and for each user. */
export const SORTS: readonly Option[] = [
  { value: 'new', text: 'board.sortNew' },
  { value: 'top', text: 'board.sortTop' },
];

export const THEMES: readonly Option[] = [
  { value: 'light', text: 'settings.themeLight' },
  { value: 'dark', text: 'settings.themeDark' },
  { value: 'system', text: 'settings.themeSystem' },
];

/** Each language in its own words. */
export const languageOptions = (languages: readonly string[]): Option[] =>
  languages.map((language) => ({
    value: language,
    name: new Intl.DisplayNames([language], { type: 'language' }).of(language),
  }));

/**
 * The empty value is "no filter". The names go to the control as they are stored: it knows the
 * language of the page.
 */
export const filterOptions = (
  any: string,
  list: BootstrapData['categories'] | BootstrapData['statuses'],
): Option[] => [
  { value: '', text: any },
  ...list.map(({ id, name }) => ({ value: id, listName: name })),
];
