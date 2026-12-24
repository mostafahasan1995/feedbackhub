import { computed, inject, signal } from '@angular/core';
import { catchError, concatMap, EMPTY, Observable, Subject, tap } from 'rxjs';
import { ApiError } from '../api/api-error';
import { messageFor } from '../api/error-interceptor';
import { Loader } from '../api/loader';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { Messages } from '../messages/messages';

/** Where the last change of a key is. */
export type SaveState = 'saved' | 'saving' | 'failed';

/**
 * Settings that are saved as soon as a control changes. `Value` is the answer of the API,
 * `Changes` what it takes. The screen shows a change at once, and goes back when the API
 * does not take it.
 */
export abstract class SettingsStore<Value, Changes extends object> extends Loader<true, Value> {
  private readonly bootstrap = inject(BootstrapStore);
  private readonly toasts = inject(Messages);
  private readonly changes = new Subject<Partial<Changes>>();
  private readonly unsaved = signal<readonly Partial<Changes>[]>([]);
  private readonly refused = signal<readonly string[]>([]);

  /** What is on its way to the API. The later change of a key counts. */
  protected readonly onTheirWay = computed<Partial<Changes>>(() =>
    Object.assign({}, ...this.unsaved()),
  );

  protected constructor(
    fetch: () => Observable<Value>,
    send: (change: Partial<Changes>) => Observable<Value>,
  ) {
    super(fetch);
    // One after the other: each answer is the whole value, so an older one must not come last.
    // It does not end with the page. What the user changed is saved, also after leaving.
    this.changes
      .pipe(
        concatMap((change) =>
          send(change).pipe(
            tap((value) => {
              this.update(() => value);
              this.done(change);
              this.forget(change);
              this.toasts.show('settings.saved');
              this.bootstrap.refresh();
            }),
            catchError((error: ApiError) => {
              this.done(change);
              // Theme and language are on the page already, also after leaving the settings.
              if (this.unsaved().length === 0) this.bootstrap.reapply();
              this.refused.update((keys) => [...keys, ...Object.keys(change)]);
              // The interceptor leaves refused fields to a form, and there is none here.
              if (Object.keys(error.fields).length > 0) this.toasts.show(messageFor(error));
              return EMPTY;
            }),
          ),
        ),
      )
      .subscribe();
  }

  save(change: Partial<Changes>): void {
    this.forget(change);
    this.unsaved.update((list) => [...list, change]);
    this.changes.next(change);
  }

  saveState(key: keyof Changes): SaveState {
    if (key in this.onTheirWay()) return 'saving';
    return this.refused().includes(key as string) ? 'failed' : 'saved';
  }

  private forget(change: Partial<Changes>): void {
    this.refused.update((keys) => keys.filter((key) => !(key in change)));
  }

  private done(change: Partial<Changes>): void {
    this.unsaved.update((list) => list.filter((item) => item !== change));
  }
}
