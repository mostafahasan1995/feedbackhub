import { HttpClient } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { ApiError, showsItsOwnErrors } from '../api/api-error';
import { messageFor } from '../api/error-interceptor';
import { Appearance } from '../appearance/appearance';
import { Session } from '../auth/session';
import { Messages } from '../messages/messages';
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
  private readonly messages = inject(Messages);
  private readonly state = signal<State>({ status: 'loading' });
  private running = false;
  private refreshing?: Subscription;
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
    this.http.get<BootstrapData>('/api/bootstrap', { context: showsItsOwnErrors() }).subscribe({
      next: (data) => {
        this.finish();
        this.show(data);
      },
      error: (error: unknown) => {
        const again = this.again();
        this.finish();
        if (error instanceof ApiError && error.code === 'registration_refused') {
          this.state.set({ status: 'refused', reason: error.detail });
          return;
        }
        this.state.set({ status: 'error' });
        // After "Try again" the page looks the same as before, so a message says that it failed.
        if (again && error instanceof ApiError) this.messages.show(messageFor(error));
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

  /**
   * After a change of settings or lists: the whole app gets the new values without a reload.
   * It fails in silence, because the change itself is saved.
   */
  refresh(): void {
    if (!this.data()) return;
    // An answer from before the last change must not come last.
    this.refreshing?.unsubscribe();
    this.refreshing = this.http
      .get<BootstrapData>('/api/bootstrap', { context: showsItsOwnErrors() })
      .subscribe({ next: (data) => this.show(data), error: () => undefined });
  }

  /** Undoes a theme or language that was shown before it was saved. */
  reapply(): void {
    const data = this.data();
    if (data) this.show(data);
  }

  private show(data: BootstrapData): void {
    this.appearance.apply(data.settings['ui.theme'], data.settings['ui.language']);
    this.state.set({ status: 'ready', data });
  }

  private finish(): void {
    this.running = false;
    this.again.set(false);
  }
}
