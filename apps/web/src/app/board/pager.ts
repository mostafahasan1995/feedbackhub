import { Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { RequestPage } from '../requests/request';

/** Up to seven pages: all. More: the first, the last and the neighbours, with 0 for a gap. */
export function pageNumbers(page: number, last: number): number[] {
  const all = Array.from({ length: last }, (_, index) => index + 1);
  if (last <= 7) return all;
  return all
    .filter((n) => n === 1 || n === last || Math.abs(n - page) <= 1)
    .flatMap((n, index, shown) => (index > 0 && n - shown[index - 1] > 1 ? [0, n] : [n]));
}

@Component({
  selector: 'app-pager',
  imports: [TranslocoPipe],
  template: `<nav class="pager" [attr.aria-label]="'board.pages' | transloco">
    <span class="soft">{{
      'board.range' | transloco: { from: from(), to: to(), total: list().total }
    }}</span>
    @if (numbers().length > 1) {
      <div>
        @for (number of numbers(); track $index) {
          @if (number === 0) {
            <span class="gap" aria-hidden="true">…</span>
          } @else {
            <button
              type="button"
              class="pg"
              [attr.aria-current]="number === list().page ? 'page' : null"
              [attr.aria-label]="'board.page' | transloco: { page: number }"
              (click)="open.emit(number)"
            >
              {{ number }}
            </button>
          }
        }
      </div>
    }
  </nav>`,
})
export class Pager {
  readonly list = input.required<RequestPage>();
  readonly open = output<number>();

  private readonly before = computed(() => (this.list().page - 1) * this.list().pageSize);
  protected readonly from = computed(() => this.before() + 1);
  protected readonly to = computed(() => this.before() + this.list().items.length);
  protected readonly numbers = computed(() =>
    pageNumbers(this.list().page, Math.ceil(this.list().total / this.list().pageSize)),
  );
}
