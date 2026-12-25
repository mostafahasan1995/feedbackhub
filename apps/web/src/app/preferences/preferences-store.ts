import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Service } from '@angular/core';
import { showsItsOwnErrors } from '../api/api-error';
import { Appearance } from '../appearance/appearance';
import { BootstrapData } from '../bootstrap/bootstrap-data';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { SettingsStore } from '../settings/settings-store';

type Values = Omit<BootstrapData['settings'], 'comments.requireApproval'>;

/** The answer of `GET /api/me`. */
export interface Me {
  id: string;
  email: string;
  displayName: string;
  /** What counts where the user has chosen nothing. */
  defaults: Values;
  /** Only what the user has chosen. */
  own: Partial<Values>;
}

/** Null takes the choice back. "No filter" is a choice too, and its word is "any". */
type Changes = { [Key in keyof Values]: Values[Key] | null } & { displayName: string };

/** The user's own name and settings. It lives as long as the page. */
@Service({ autoProvided: false })
export class PreferencesStore extends SettingsStore<Me, Changes> {
  /** What the user has chosen, as if everything on its way were saved. */
  readonly own = computed<Partial<Values>>(() => {
    const own: Record<string, unknown> = { ...this.value()?.own };
    for (const [key, value] of Object.entries(this.onTheirWay())) {
      if (key === 'displayName') continue;
      if (value === null) delete own[key];
      else own[key] = value === 'any' ? null : value;
    }
    return own;
  });
  /** What counts for the user. */
  readonly shown = computed<Values | undefined>(() => {
    const me = this.value();
    return me && { ...me.defaults, ...this.own() };
  });

  constructor() {
    const http = inject(HttpClient);
    super(
      () => http.get<Me>('/api/me', { context: showsItsOwnErrors() }),
      (change) => http.patch<Me>('displayName' in change ? '/api/me' : '/api/me/settings', change),
    );
    const appearance = inject(Appearance);
    const bootstrap = inject(BootstrapStore);
    // Theme and language do not wait for the API. An answer about an older choice, which the
    // app may still get, does not win.
    effect(() => {
      bootstrap.data();
      const shown = this.shown();
      if (shown) appearance.apply(shown['ui.theme'], shown['ui.language']);
    });
  }
}
