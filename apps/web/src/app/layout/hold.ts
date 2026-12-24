import { Directive, input, Signal } from '@angular/core';

/**
 * `<dialog [appHold]="busy">`: while a call runs, the user cannot close the dialog and so miss how
 * the call ends. It takes the signal, not its value: a value arrives with the next rendering, and
 * until then Escape would still close the dialog.
 *
 * `cancel` alone does not hold it. The browser lets the page stop it only once, and the next Escape
 * closes the dialog. So the key itself is stopped, on the document, because the focus can be
 * outside. `closedby` is for ways to close without a key, like "back" on Android; not every browser
 * knows it.
 */
@Directive({
  selector: 'dialog[appHold]',
  host: {
    '[attr.closedby]': "appHold()() ? 'none' : null",
    '(cancel)': 'hold($event)',
    '(document:keydown.escape)': 'hold($event)',
  },
})
export class Hold {
  readonly appHold = input.required<Signal<boolean>>();

  protected hold(event: Event): void {
    if (this.appHold()()) event.preventDefault();
  }
}
