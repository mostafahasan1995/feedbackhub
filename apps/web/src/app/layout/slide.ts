import {
  afterNextRender,
  Directive,
  ElementRef,
  inject,
  Injector,
  input,
  OnChanges,
} from '@angular/core';

/** The user's device asks for less motion. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const GLIDE = 'cubic-bezier(.2,.8,.2,1)';
const SPRING = 'cubic-bezier(.34,1.56,.64,1)';

/**
 * Rows slide to their new place when the list changes (`flip` in the prototype).
 * Each row has a `data-k` that stays the same: `<div [appSlide]="rows()">…<p data-k="1">`.
 */
@Directive({ selector: '[appSlide]' })
export class Slide implements OnChanges {
  /** Only its change matters: Angular calls `ngOnChanges` before it draws the new rows. */
  readonly appSlide = input.required<unknown>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  ngOnChanges(): void {
    const before = this.places();
    if (before.size === 0 || calm()) return;
    afterNextRender(() => this.animate(before), { injector: this.injector });
  }

  private rows(): HTMLElement[] {
    return [...this.host.querySelectorAll<HTMLElement>('[data-k]')];
  }

  private places(): Map<string, DOMRect> {
    return new Map(this.rows().map((row) => [row.dataset['k'] ?? '', row.getBoundingClientRect()]));
  }

  private animate(before: Map<string, DOMRect>): void {
    let added = 0;
    const after = this.places();
    for (const row of this.rows()) {
      const key = row.dataset['k'] ?? '';
      const from = before.get(key);
      const to = after.get(key);
      if (!to) continue;
      if (!from) {
        row.animate(
          [
            { opacity: 0, transform: 'translateY(14px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 360, delay: Math.min(added++, 8) * 30, easing: GLIDE, fill: 'backwards' },
        );
        continue;
      }
      const x = from.left - to.left;
      const y = from.top - to.top;
      if (row.classList.contains('col')) {
        // The chart: columns stand on the same line, so they grow and change places.
        if (Math.abs(from.height - to.height) > 0.5 || Math.abs(x) > 1)
          row.animate(
            [
              { height: `${from.height}px`, transform: `translateX(${x}px)` },
              { height: `${to.height}px`, transform: 'none' },
            ],
            { duration: 560, easing: SPRING },
          );
      } else if (Math.abs(x) + Math.abs(y) > 1) {
        row.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], {
          duration: 420,
          easing: GLIDE,
        });
      }
    }
  }
}
