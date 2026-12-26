import { Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError } from '../api/api-error';
import { messageFor } from '../api/error-interceptor';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { isolated } from '../i18n/isolated';
import { ListNamePipe } from '../i18n/pipes';
import { Icon } from '../layout/icon';
import { Messages } from '../messages/messages';
import { FeedbackRequest, RequestStatus } from '../requests/request';
import { RequestsApi, TriageChange } from '../requests/requests-api';

/** What an admin does with a request: status, pin, delete. A change is saved at once. */
@Component({
  selector: 'app-triage',
  imports: [Icon, ListNamePipe, TranslocoPipe],
  template: `<div class="box">
    <h2>{{ 'triage.title' | transloco }}</h2>
    <div class="f">
      <label for="triage-status">{{ 'request.status' | transloco }}</label>
      <select class="in" id="triage-status" (change)="move(status)" #status>
        @for (choice of statuses(); track choice.id) {
          <option [value]="choice.id" [selected]="choice.id === request().status.id">
            {{ isolated(choice.name | listName) }}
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
  private readonly api = inject(RequestsApi);
  private readonly messages = inject(Messages);

  /** The statuses in use, and the request's own when it is retired. */
  protected readonly statuses = computed(() => {
    const now = this.request().status;
    const inUse: RequestStatus[] = this.bootstrap.data()?.statuses ?? [];
    return inUse.some(({ id }) => id === now.id) ? inUse : [...inUse, now];
  });

  protected readonly isolated = isolated;

  protected move(select: HTMLSelectElement): void {
    this.send(
      { statusId: select.value },
      'triage.moved',
      () => (select.value = this.request().status.id),
    );
  }

  protected pin(box: HTMLInputElement): void {
    this.send(
      { pinned: box.checked },
      box.checked ? 'triage.pinned' : 'triage.unpinned',
      () => (box.checked = this.request().pinned),
    );
  }

  /**
   * It does not end with the page. What the admin changed is saved, also after leaving.
   * `done` is the translation key of the message, and `undo` puts the control back.
   */
  private send(change: TriageChange, done: string, undo: () => void): void {
    this.api.triage(this.request().id, change).subscribe({
      next: () => this.messages.show(done),
      error: (error: ApiError) => {
        undo();
        // The interceptor leaves a refused field to a form, and there is none here.
        if (Object.keys(error.fields).length > 0) this.messages.show(messageFor(error));
      },
    });
  }
}
