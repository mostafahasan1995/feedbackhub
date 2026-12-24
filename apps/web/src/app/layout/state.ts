import { Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SHAPE } from './mark';

/**
 * What a page shows instead of its content: it is loading, there is nothing, or it failed.
 * All texts are translation keys. Buttons go inside the element.
 */
@Component({
  selector: 'app-state',
  imports: [TranslocoPipe],
  templateUrl: './state.html',
})
export class State {
  readonly kind = input.required<'loading' | 'empty' | 'error'>();
  /** For "loading" this is what a screen reader says. */
  readonly heading = input.required<string>();
  readonly text = input('');
  /** The state is the whole page, so its heading is the page's heading. */
  readonly wholePage = input(false);
  /** Shows the button "Try again", which emits `retry`. */
  readonly canRetry = input(false);
  readonly retry = output();

  protected readonly shape = SHAPE;
  protected readonly rows = [1, 2, 3, 4, 5, 6];
}
