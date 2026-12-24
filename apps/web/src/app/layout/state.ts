import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Icon } from './icon';
import { SHAPE } from './mark';

/**
 * What a page shows instead of its content: it is loading, there is nothing, or it failed.
 * All texts are translation keys. Buttons go inside the element.
 */
@Component({
  selector: 'app-state',
  imports: [Icon, TranslocoPipe],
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
  /** While it tries again, the button stays, so that the keyboard does not lose its place. */
  readonly busy = input(false);
  readonly retry = output();

  protected readonly shape = SHAPE;
  protected readonly rows = [1, 2, 3, 4, 5, 6];
  /** A screen reader reads what changes in a live region, so the text comes after the region. */
  protected readonly announced = signal(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private pageHeading: HTMLElement | null = null;

  constructor() {
    afterNextRender(() => this.announced.set(true));
    inject(DestroyRef).onDestroy(() => this.handOverFocus());
  }

  protected tryAgain(): void {
    if (this.busy()) return;
    this.pageHeading = this.host.closest('main')?.querySelector('h1') ?? null;
    this.retry.emit();
  }

  /** It worked and this button goes away: the focus moves on, if it was still here. */
  private handOverFocus(): void {
    const focused = document.activeElement;
    if (focused === null || focused === document.body || this.host.contains(focused))
      this.pageHeading?.focus({ preventScroll: true });
  }
}
