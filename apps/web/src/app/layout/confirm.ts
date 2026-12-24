import { Component, ElementRef, input, output, Signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Hold } from './hold';
import { Icon } from './icon';

let dialogs = 0;

/**
 * Asks before something is deleted. All texts are translation keys. The parent opens it, makes the
 * call after `confirmed`, which can come twice, and closes it when the call has ended, also after
 * an error: the message at the edge of the screen is behind the dialog.
 */
@Component({
  selector: 'app-confirm',
  imports: [Hold, Icon, TranslocoPipe],
  template: `<dialog
    class="ask"
    [attr.aria-labelledby]="id"
    [attr.aria-describedby]="id + '-text'"
    [appHold]="busy()"
    #dialog
  >
    <h2 [id]="id">{{ heading() | transloco }}</h2>
    <p class="soft" [id]="id + '-text'">{{ text() | transloco }}</p>
    <div class="row">
      <button
        type="button"
        class="btn danger"
        [class.busy]="busy()()"
        [attr.aria-disabled]="busy()() || null"
        (click)="confirm()"
      >
        <app-icon [name]="busy()() ? 'load' : 'trash'" />{{ action() | transloco }}
      </button>
      <button type="button" class="btn line" (click)="cancel()" #keep>
        {{ 'form.cancel' | transloco }}
      </button>
    </div>
  </dialog>`,
})
export class Confirm {
  readonly heading = input.required<string>();
  readonly text = input.required<string>();
  readonly action = input.required<string>();
  /** The signal, not its value: see `Hold`. */
  readonly busy = input.required<Signal<boolean>>();
  readonly confirmed = output();

  protected readonly id = `confirm-${++dialogs}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly keep = viewChild.required<ElementRef<HTMLElement>>('keep');

  open(): void {
    this.dialog().nativeElement.showModal();
    // A second Enter by mistake must not delete anything.
    this.keep().nativeElement.focus();
  }

  close(): void {
    this.dialog().nativeElement.close();
  }

  protected cancel(): void {
    if (!this.busy()()) this.close();
  }

  protected confirm(): void {
    this.confirmed.emit();
  }
}
