import { Component, computed, input } from '@angular/core';

/** The icon paths of docs/design/prototype.html (object `P` in its script). */
const PATHS = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-4-4',
  plus: 'M12 5v14M5 12h14',
  x: 'M6 6l12 12M18 6 6 18',
  chat: 'M20 11.500a7.500 7.500 0 0 1-11 6.600L4 19l1-4.500a7.500 7.500 0 1 1 15-3Z',
  pin: 'M9 4h6l-1 6 4 4H6l4-4-1-6ZM12 14v6',
  back: 'M19 12H5M11 6l-6 6 6 6',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  edit: 'M4 20h4L19 9l-4-4L4 16v4Z',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  check: 'M5 12.500 10 17l9-10',
  warn: 'M12 8v5M12 16.500v.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM5 20c1-4 4-5 7-5s6 1 7 5',
  out: 'M14 4h5v16h-5M4 12h10M10 8l4 4-4 4',
  key: 'M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6l-7-3Z',
  load: 'M12 3a9 9 0 1 0 9 9',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  star: 'M12 4v16M5 8l14 8M19 8 5 16',
} as const;

export type IconName = keyof typeof PATHS;

@Component({
  selector: 'app-icon',
  template: `<svg class="ic" [class.turns]="turns()" viewBox="0 0 24 24" aria-hidden="true">
    <path [attr.d]="path()" />
  </svg>`,
})
export class Icon {
  readonly name = input.required<IconName>();
  /** An arrow that points along the line of text. In a right-to-left page it points the other way. */
  protected readonly turns = computed(() => this.name() === 'back' || this.name() === 'out');
  protected readonly path = computed(() => PATHS[this.name()]);
}
