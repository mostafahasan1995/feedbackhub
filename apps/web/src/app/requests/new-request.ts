import {
  Component,
  DestroyRef,
  ElementRef,
  inject,
  Service,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Subject } from 'rxjs';
import { ApiError } from '../api/api-error';
import { NEWEST_FIRST, toAddress } from '../board/view';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { Icon } from '../layout/icon';
import { Messages } from '../messages/messages';
import { RequestForm } from './request-form';
import { RequestDraft, RequestsApi } from './requests-api';

/** Opens the dialog from any button of the app. */
@Service()
export class NewRequest {
  private readonly wanted = new Subject<void>();
  readonly opened = this.wanted.asObservable();

  open(): void {
    this.wanted.next();
  }
}

/** The dialog for a new request. The app holds one, next to the page. */
@Component({
  selector: 'app-new-request',
  imports: [Icon, RequestForm, TranslocoPipe],
  template: `<dialog
    aria-labelledby="new-request"
    (cancel)="hold($event)"
    (close)="clear()"
    #dialog
  >
    @if (start(); as start) {
      <app-request-form
        kind="new"
        [start]="start"
        [busy]="busy()"
        [error]="error()"
        (save)="submit($event)"
        (closed)="close()"
      >
        <div class="row">
          <h2 id="new-request">{{ 'form.new' | transloco }}</h2>
          <button
            type="button"
            class="icon push"
            [attr.aria-label]="'messages.close' | transloco"
            (click)="close()"
          >
            <app-icon name="x" />
          </button>
        </div>
      </app-request-form>
    }
  </dialog>`,
})
export class NewRequestDialog {
  private readonly api = inject(RequestsApi);
  private readonly bootstrap = inject(BootstrapStore);
  private readonly destroyed = inject(DestroyRef);
  private readonly messages = inject(Messages);
  private readonly router = inject(Router);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** What the form starts with. `undefined`: the dialog is closed. */
  protected readonly start = signal<RequestDraft | undefined>(undefined);
  protected readonly busy = signal(false);
  protected readonly error = signal<ApiError | undefined>(undefined);

  constructor() {
    inject(NewRequest)
      .opened.pipe(takeUntilDestroyed())
      .subscribe(() => this.open());
  }

  private open(): void {
    // On the board, what the user searched for and did not find is a good first title.
    const search: unknown = this.router.parseUrl(this.router.url).queryParams['q'];
    const title = typeof search === 'string' ? search.trim().slice(0, 90) : '';
    this.error.set(undefined);
    this.start.set({ title, description: '', categoryId: '' });
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    if (!this.busy()) this.dialog().nativeElement.close();
  }

  /** The browser tells this a moment later, and the dialog can be open again by then. */
  protected clear(): void {
    if (!this.dialog().nativeElement.open) this.start.set(undefined);
  }

  /** Escape. While the call runs, the dialog stays: the user must see how it ends. */
  protected hold(event: Event): void {
    if (this.busy()) event.preventDefault();
  }

  protected submit(draft: RequestDraft): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(undefined);
    this.api
      .create(draft)
      .pipe(takeUntilDestroyed(this.destroyed))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.close();
          this.messages.show('form.submitted');
          this.showOnBoard();
        },
        error: (error: ApiError) => {
          this.busy.set(false);
          this.error.set(error);
        },
      });
  }

  /** The new request is the first one there, below the pinned ones. */
  private showOnBoard(): void {
    const settings = this.bootstrap.data()?.settings;
    const queryParams = settings && toAddress(NEWEST_FIRST, settings);
    void this.router.navigate(['/'], { queryParams });
  }
}
