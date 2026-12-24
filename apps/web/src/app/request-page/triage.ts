import { Component, computed, inject, input, output } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { TranslocoPipe } from '@jsverse/transloco';
import { catchError, concatMap, EMPTY, Subject, tap } from 'rxjs';
import { ApiError } from '../api/api-error';
import { messageFor } from '../api/error-interceptor';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { Icon } from '../layout/icon';
import { Messages } from '../messages/messages';
import { FeedbackRequest, RequestStatus } from '../requests/request';
import { RequestStore } from './request-store';

interface Change {
  id: string;
  body: { statusId: string } | { pinned: boolean };
  /** The translation key of the message when it worked. */
  done: string;
  /** Puts the control back when it did not work. */
  undo: () => void;
}

/** What an admin does with a request: status, pin, delete. A change is saved at once. */
@Component({
  selector: 'app-triage',
  imports: [Icon, TranslocoPipe],
  template: `<div class="box">
    <h2>{{ 'triage.title' | transloco }}</h2>
    <div class="f">
      <label for="triage-status">{{ 'request.status' | transloco }}</label>
      <select class="in" id="triage-status" (change)="move(status)" #status>
        @for (choice of statuses(); track choice.id) {
          <option [value]="choice.id" [selected]="choice.id === request().status.id">
            {{ choice.name }}
          </option>
        }
      </select>
    </div>
    <div class="line2">
      <label for="triage-pin">{{ 'triage.pin' | transloco }}</label>
      <input
        type="checkbox"
        class="sw"
        id="triage-pin"
        [checked]="request().pinned"
        (change)="pin(pinned)"
        #pinned
      />
    </div>
    @if (canDelete()) {
      <button type="button" class="btn danger" (click)="remove.emit()">
        <app-icon name="trash" />{{ 'request.deleteAction' | transloco }}
      </button>
    }
  </div>`,
})
export class Triage {
  readonly request = input.required<FeedbackRequest>();
  /** The author has this button under the text already. */
  readonly canDelete = input.required<boolean>();
  readonly remove = output();

  private readonly bootstrap = inject(BootstrapStore);
  private readonly http = inject(HttpClient);
  private readonly messages = inject(Messages);
  private readonly store = inject(RequestStore);
  private readonly changes = new Subject<Change>();

  /** The statuses in use, and the request's own when it is retired. */
  protected readonly statuses = computed(() => {
    const now = this.request().status;
    const inUse: RequestStatus[] = this.bootstrap.data()?.statuses ?? [];
    return inUse.some(({ id }) => id === now.id) ? inUse : [...inUse, now];
  });

  constructor() {
    // One after the other: each answer is the whole request, so an older one must not come last.
    // It does not end with the page. What the admin changed is saved, also after leaving.
    this.changes
      .pipe(
        concatMap(({ id, body, done, undo }) =>
          this.http.patch<FeedbackRequest>(`/api/admin/requests/${id}`, body).pipe(
            tap((saved) => {
              this.store.update((shown) => (shown.id === id ? saved : shown));
              this.messages.show(done);
            }),
            catchError((error: ApiError) => {
              undo();
              // The interceptor leaves a refused field to a form, and there is none here.
              if (Object.keys(error.fields).length > 0) this.messages.show(messageFor(error));
              return EMPTY;
            }),
          ),
        ),
      )
      .subscribe();
  }

  protected move(select: HTMLSelectElement): void {
    this.changes.next({
      id: this.request().id,
      body: { statusId: select.value },
      done: 'triage.moved',
      undo: () => (select.value = this.request().status.id),
    });
  }

  protected pin(box: HTMLInputElement): void {
    this.changes.next({
      id: this.request().id,
      body: { pinned: box.checked },
      done: box.checked ? 'triage.pinned' : 'triage.unpinned',
      undo: () => (box.checked = this.request().pinned),
    });
  }
}
