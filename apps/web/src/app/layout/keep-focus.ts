import { afterEveryRender, Directive, ElementRef, inject, input } from '@angular/core';

const handled = new WeakSet<Event>();

/**
 * When the focused element inside goes away (a deleted row, a button that did its work), the
 * browser forgets where the keyboard was. Then the focus moves to the element given here:
 * `<div [appKeepFocus]="heading">`, or to the h1 inside: `<div appKeepFocus>`. The element needs
 * `tabindex="-1"`.
 */
@Directive({ selector: '[appKeepFocus]', host: { '(focusin)': 'remember($event)' } })
export class KeepFocus {
  readonly appKeepFocus = input.required<HTMLElement | ''>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private last: Node | null = null;

  constructor() {
    afterEveryRender(() => {
      if (!this.last || this.host.contains(this.last)) return;
      this.last = null;
      // The user, or a dialog, may already have moved the focus on.
      const focused = document.activeElement;
      if (focused === null || focused === document.body)
        (this.appKeepFocus() || this.host.querySelector('h1'))?.focus({ preventScroll: true });
    });
  }

  protected remember(event: Event): void {
    // Inside of another one, the inner one takes care: its element is nearer.
    this.last = handled.has(event) ? null : (event.target as Node);
    handled.add(event);
  }
}
