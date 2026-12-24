import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Messages } from './messages';

/** The live region is always there: a screen reader announces only what is added to it later. */
@Component({
  selector: 'app-toasts',
  imports: [TranslocoPipe],
  template: `<div id="toasts" role="status" aria-live="polite">
    @for (message of messages.list(); track message.id) {
      <div class="toast">
        {{ message.text | transloco }}
        <button type="button" (click)="messages.close(message.id)">
          {{ 'messages.close' | transloco }}
        </button>
      </div>
    }
  </div>`,
})
export class Toasts {
  protected readonly messages = inject(Messages);
}
