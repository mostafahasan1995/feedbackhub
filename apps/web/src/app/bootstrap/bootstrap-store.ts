import { HttpClient } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { ApiError, showsItsOwnErrors } from '../api/api-error';
import { Appearance } from '../appearance/appearance';
import { Session } from '../auth/session';
import { BootstrapData } from './bootstrap-data';

type State =
  | { status: 'loading' | 'error' }
  | { status: 'refused'; reason: string }
  | { status: 'ready'; data: BootstrapData };

/** Everything the app needs once: the user, the settings, the flags and the lists for filters. */
@Service()
export class BootstrapStore {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);
  private readonly appearance = inject(Appearance);
  private readonly state = signal<State>({ status: 'loading' });
  private running = false;
  private readonly again = signal(false);

  readonly status = computed(() => this.state().status);
  /** The error stays on the screen while the app tries again. */
  readonly retrying = this.again.asReadonly();
  /** `undefined` until the answer is there. */
  readonly data = computed(() => {
    const state = this.state();
    return state.status === 'ready' ? state.data : undefined;
  });
  /** Why the server refused the registration, in English. */
  readonly refusal = computed(() => {
    const state = this.state();
    return state.status === 'refused' ? state.reason : '';
  });

  load(): void {
    if (this.running) return;
    if (!this.session.signedIn) {
      this.state.set({ status: 'error' });
      return;
    }
    this.running = true;
    // At the start the page itself shows a failure. After "Try again" it already does, so a
    // message says that it failed once more.
    const context = this.again() ? undefined : showsItsOwnErrors();
    this.http.get<BootstrapData>('/api/bootstrap', { context }).subscribe({
      next: (data) => {
        this.finish();
        this.appearance.apply(data.settings['ui.theme'], data.settings['ui.language']);
        this.state.set({ status: 'ready', data });
      },
      error: (error: unknown) => {
        this.finish();
        this.state.set(
          error instanceof ApiError && error.code === 'registration_refused'
            ? { status: 'refused', reason: error.detail }
            : { status: 'error' },
        );
      },
    });
  }

  retry(): void {
    if (this.running) return;
    if (!this.session.signedIn) {
      this.session.signIn();
      return;
    }
    this.again.set(true);
    this.load();
  }

  private finish(): void {
    this.running = false;
    this.again.set(false);
  }
}
