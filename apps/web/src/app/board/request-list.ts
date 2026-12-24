import { HttpClient } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, map, of, Subject, switchMap } from 'rxjs';
import { ApiError, showsItsOwnErrors } from '../api/api-error';
import { messageFor } from '../api/error-interceptor';
import { Messages } from '../messages/messages';
import { RequestPage } from '../requests/request';

type State =
  | { status: 'loading' }
  | { status: 'error'; error: ApiError }
  | { status: 'ready'; page: RequestPage };

/** The page of requests that the board shows. It lives as long as the board. */
@Service({ autoProvided: false })
export class RequestList {
  private readonly http = inject(HttpClient);
  private readonly messages = inject(Messages);
  private readonly state = signal<State>({ status: 'loading' });
  private readonly pending = signal<false | 'load' | 'retry'>(false);
  private readonly queries = new Subject<Record<string, string>>();
  private query: Record<string, string> = {};

  readonly status = computed(() => this.state().status);
  readonly page = computed(() => {
    const state = this.state();
    return state.status === 'ready' ? state.page : undefined;
  });
  readonly error = computed(() => {
    const state = this.state();
    return state.status === 'error' ? state.error : undefined;
  });
  /** The rows of the last view stay on the screen until the new ones are there. */
  readonly busy = computed(() => this.pending() !== false);
  /** The error stays on the screen while the board tries again. */
  readonly retrying = computed(() => this.pending() === 'retry');

  constructor() {
    this.queries
      .pipe(
        // A newer view cancels the call for the older one, so an answer never comes too late.
        switchMap((params) =>
          this.http
            .get<RequestPage>('/api/requests', { params, context: showsItsOwnErrors() })
            .pipe(
              map((page): State => ({ status: 'ready', page })),
              catchError((error: ApiError) => of<State>({ status: 'error', error })),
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

  load(query: Record<string, string>): void {
    this.query = query;
    if (this.status() === 'error') this.state.set({ status: 'loading' });
    this.pending.set('load');
    this.queries.next(query);
  }

  retry(): void {
    if (this.pending()) return;
    this.pending.set('retry');
    this.queries.next(this.query);
  }
}
