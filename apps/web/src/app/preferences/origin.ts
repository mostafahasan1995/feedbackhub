import { Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** Says where the value of a setting comes from, and takes the user's own one back. */
@Component({
  selector: 'app-origin',
  imports: [TranslocoPipe],
  template: `<p class="origin" [id]="of() + '-origin'">
    @if (yours()) {
      {{ 'preferences.yours' | transloco }}
      <button
        type="button"
        class="link"
        [attr.aria-label]="'preferences.resetOf' | transloco: { setting: (label() | transloco) }"
        (click)="takeBack.emit()"
      >
        {{ 'preferences.reset' | transloco }}
      </button>
    } @else {
      {{ 'preferences.default' | transloco }}
    }
  </p>`,
})
export class Origin {
  /** The id of the control. */
  readonly of = input.required<string>();
  /** The name of the setting, a translation key. */
  readonly label = input.required<string>();
  readonly yours = input.required<boolean>();
  readonly takeBack = output<void>();
}
