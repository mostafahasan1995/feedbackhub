import { Component } from '@angular/core';

/** The brand shape, a speech bubble that points up (`SHAPE` in docs/design/prototype.html). */
export const SHAPE =
  'M24.4 3.5a5.2 5.2 0 0 1 7.2 0L38.8 10.5H44a10 10 0 0 1 10 10V52a10 10 0 0 1-10 10H12A10 10 0 0 1 2 52V20.5a10 10 0 0 1 10-10h5.2Z';

/** The logo's sign for a blue background: a white bubble with a blue F. */
@Component({
  selector: 'app-mark',
  template: `<svg class="mark" viewBox="0 0 56 64" aria-hidden="true">
    <path fill="#fff" [attr.d]="shape" />
    <path
      d="M20 49V25h18M20 37h13"
      fill="none"
      stroke="#2a3cff"
      stroke-width="7"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>`,
})
export class Mark {
  protected readonly shape = SHAPE;
}
