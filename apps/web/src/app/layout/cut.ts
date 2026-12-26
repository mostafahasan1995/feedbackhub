import { afterEveryRender, Directive, ElementRef, inject } from '@angular/core';

/**
 * A row that scrolls sideways shows on which side it goes on: `data-cut` holds "start", "end" or
 * both, and the stylesheet lets the row fade out there.
 */
@Directive({
  selector: '[appCut]',
  host: { '(scroll)': 'look()', '(window:resize)': 'look()' },
})
export class Cut {
  private readonly row = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    // Links come and go, and their texts change with the language.
    afterEveryRender({ read: () => this.look() });
    // jsdom has no fonts. In a browser the texts get another width when ours arrive.
    (document.fonts as FontFaceSet | undefined)?.ready.then(() => this.look());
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
