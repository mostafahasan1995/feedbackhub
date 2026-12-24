import { Component, computed, inject, linkedSignal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Session } from '../auth/session';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { Avatar } from '../layout/avatar';
import { KeepFocus } from '../layout/keep-focus';
import { State } from '../layout/state';
import { Choice } from '../settings/choice';
import { filterOptions, languageOptions, SORTS, THEMES } from '../settings/options';
import { Switch } from '../settings/switch';
import { Refusal, TextSetting } from '../settings/text-setting';
import { DeleteAccount } from './delete-account';
import { Origin } from './origin';
import { PreferencesStore } from './preferences-store';

/** The settings that belong to one user. Each change is saved at once. */
@Component({
  selector: 'app-preferences',
  imports: [
    Avatar,
    Choice,
    DeleteAccount,
    KeepFocus,
    Origin,
    State,
    Switch,
    TextSetting,
    TranslocoPipe,
  ],
  providers: [PreferencesStore],
  templateUrl: './preferences.html',
})
export class Preferences {
  protected readonly store = inject(PreferencesStore);
  protected readonly bootstrap = inject(BootstrapStore);
  protected readonly session = inject(Session);

  protected readonly themes = THEMES;
  protected readonly sorts = SORTS;
  protected readonly languages = languageOptions(
    inject(TranslocoService).getAvailableLangs() as string[],
  );
  protected readonly statuses = computed(() =>
    filterOptions('board.anyStatus', this.bootstrap.data()?.statuses ?? []),
  );
  protected readonly categories = computed(() =>
    filterOptions('board.anyCategory', this.bootstrap.data()?.categories ?? []),
  );

  /** On its own, so that the answer to another save does not start `name` again. */
  private readonly savedName = computed(() => this.store.value()?.displayName ?? '');
  /** The name as it is being written. */
  protected readonly name = linkedSignal(() => this.savedName());

  /** Without the lists of the app, the filters would show the wrong choice. */
  protected readonly failed = computed(
    () => !!this.store.error() || this.bootstrap.status() === 'error',
  );

  constructor() {
    this.store.load(true);
  }

  protected retry(): void {
    if (this.store.error()) this.store.retry();
    if (this.bootstrap.status() === 'error') this.bootstrap.retry();
  }

  /** The button goes away with this, so the focus moves to the control first. */
  protected reset(key: string, control: string): void {
    this.store.save({ [key]: null });
    document.getElementById(control)?.focus();
  }

  protected readonly checkName = (name: string): Refusal | undefined => {
    const { length } = [...name];
    return length >= 2 && length <= 40 ? undefined : { text: 'preferences.nameWrong' };
  };
}
