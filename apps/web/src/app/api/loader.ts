import { computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, map, Observable, of, Subject, switchMap } from 'rxjs';
import { Messages } from '../messages/messages';
import { ApiError } from './api-error';
import { messageFor } from './error-interceptor';

type State<Value> =
  { status: 'loading' } | { status: 'error'; error: ApiError } | { status: 'ready'; value: Value };

/**
 * What a screen loads from the API, with its loading and error state. A store extends it.
 * The call must be marked with `showsItsOwnErrors()`: the screen shows the error.
 */
export abstract class Loader<Query, Value> {
  private readonly messages = inject(Messages);
  private readonly state = signal<State<Value>>({ status: 'loading' });
  private readonly pending = signal<false | 'load' | 'retry'>(false);
  private readonly queries = new Subject<Query>();
  protected query?: Query;

  readonly value = computed(() => {
    const state = this.state();
    return state.status === 'ready' ? state.value : undefined;
  });
  readonly error = computed(() => {
    const state = this.state();
    return state.status === 'error' ? state.error : undefined;
  });
  /** The old value stays on the screen until the new one is there. */
  readonly busy = computed(() => this.pending() !== false);
  /** The error stays on the screen while the user tries again. */
  readonly retrying = computed(() => this.pending() === 'retry');

  constructor(fetch: (query: Query) => Observable<Value>) {
    this.queries
      .pipe(
        // A newer query cancels the call for the older one, so an answer never comes too late.
        switchMap((query) =>
          fetch(query).pipe(
            map((value): State<Value> => ({ status: 'ready', value })),
            catchError((error: ApiError) => of<State<Value>>({ status: 'error', error })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => {
        const again = this.pending() === 'retry';
        this.pending.set(false);
        this.state.set(state);
        // After "Try again" the page looks the same as before, so a message says that it failed.
        if (again && state.status === 'error') this.messages.show(messageFor(state.error));
      });
  }

  load(query: Query): void {
    this.query = query;
    if (this.error()) this.state.set({ status: 'loading' });
    this.pending.set('load');
    this.queries.next(query);
  }

  retry(): void {
    if (this.pending() || this.query === undefined) return;
    this.pending.set('retry');
    this.queries.next(this.query);
  }

  /** Changes the value on the screen, for example after the API has saved something. */
  update(change: (value: Value) => Value): void {
    const value = this.value();
    if (value !== undefined) this.state.set({ status: 'ready', value: change(value) });
  }
}
