import { afterEveryRender, Directive, ElementRef, inject } from '@angular/core';

/**
 * A row that scrolls sideways shows on which side it goes on: `data-cut` holds "start", "end" or
 * both, and the stylesheet lets the row fade out there.
 */
@Directive({
  selector: '[appCut]',
  host: { '(scroll)': 'look()', '(window:resize)': 'look()', '(focusin)': 'show($event)' },
})
export class Cut {
  private readonly row = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    // Links come and go, and their texts change with the language.
    afterEveryRender({ read: () => this.look() });
    // jsdom has no fonts. In a browser the texts get another width when ours arrive.
    (document.fonts as FontFaceSet | undefined)?.ready.then(() => this.look());
  }

  /** The browser is content with a link that has the focus and is half in the fade. */
  protected show(event: FocusEvent): void {
    const link = event.target as Element;
    // Only for the keyboard: under a pointer the row would move away before the click arrives.
    if (!this.row.dataset['cut'] || !link.matches(':focus-visible')) return;
    // `scroll-padding-inline` in header.css keeps the width of the fade free.
    link.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  protected look(): void {
    const { clientWidth, scrollLeft, scrollWidth } = this.row;
    // From right to left the numbers are negative.
    const before = Math.abs(scrollLeft);
    const after = scrollWidth - clientWidth - before;
    // Half a pixel is a rounded number and not a link out of sight.
    const cut = [before > 1 && 'start', after > 1 && 'end'].filter(Boolean).join(' ');
    if (this.row.dataset['cut'] !== cut) this.row.dataset['cut'] = cut;
  }
}
