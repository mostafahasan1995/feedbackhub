import { ParamMap, Params } from '@angular/router';
import { BootstrapData } from '../bootstrap/bootstrap-data';

/**
 * What the board shows, as text and as it stands in the address. An empty text means "no filter".
 * A value written by hand is not checked here: the API refuses it, and the board says so.
 */
export interface View {
  mine: string;
  status: string;
  category: string;
  q: string;
  sort: string;
  page: string;
  pageSize: string;
}

type Settings = BootstrapData['settings'];

/** "No filter", said out loud: an empty address means "my default filter". */
const ANY = 'any';

export function defaultView(settings: Settings): View {
  return {
    mine: '',
    status: settings['list.status'] ?? '',
    category: settings['list.category'] ?? '',
    q: '',
    sort: settings['list.sort'],
    page: '1',
    pageSize: '',
  };
}

const NAMES = Object.keys({
  mine: 0,
  status: 0,
  category: 0,
  q: 0,
  sort: 0,
  page: 0,
  pageSize: 0,
} satisfies Record<keyof View, 0>) as (keyof View)[];

/** Where a new request is easy to find. */
export const NEWEST_FIRST: View = {
  mine: '',
  status: '',
  category: '',
  q: '',
  sort: 'new',
  page: '1',
  pageSize: '',
};

/** All requests of the user, also with default filters. The order stays the one they like. */
export const allMine = (settings: Settings): View => ({
  ...defaultView(settings),
  mine: 'true',
  status: '',
  category: '',
});

/** The list of `NEWEST_FIRST`, on any of its pages. */
export const isNewestFirst = (view: View): boolean =>
  NAMES.every((name) => name === 'page' || view[name] === NEWEST_FIRST[name]);

/** What the address says, and the user's defaults where it says nothing. */
export function readView(address: ParamMap, settings: Settings): View {
  const view = defaultView(settings);
  for (const name of NAMES) {
    const value = address.get(name);
    if (value !== null) view[name] = value;
  }
  if (view.status === ANY) view.status = '';
  if (view.category === ANY) view.category = '';
  return view;
}

/** The shortest address for this view: only what differs from the defaults. */
export function toAddress(view: View, settings: Settings): Params {
  const defaults = defaultView(settings);
  const params: Params = {};
  for (const name of NAMES) if (view[name] !== defaults[name]) params[name] = view[name] || ANY;
  return params;
}

/** The query of `GET /api/requests` for this view. */
export function toApiQuery(view: View): Record<string, string> {
  return Object.fromEntries(Object.entries(view).filter(([, value]) => value !== ''));
}
