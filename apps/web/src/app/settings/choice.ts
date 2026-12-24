import { Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** One option of a list. `text` is a translation key, `name` is shown as it is. */
export interface Option {
  value: string;
  text?: string;
  name?: string;
}

/** A setting with a few possible values. */
@Component({
  selector: 'app-choice',
  imports: [TranslocoPipe],
  template: `<div class="f">
    <label [attr.for]="name()">{{ label() | transloco }}</label>
    <select class="in" [id]="name()" (change)="chosen.emit(select.value)" #select>
      @for (option of options(); track option.value) {
        <option [value]="option.value" [selected]="option.value === value()">
          {{ option.text ? (option.text | transloco) : option.name }}
        </option>
      }
    </select>
  </div>`,
})
export class Choice {
  /** The id of the control on the page. */
  readonly name = input.required<string>();
  readonly label = input.required<string>();
  readonly options = input.required<readonly Option[]>();
  readonly value = input.required<string>();
  readonly chosen = output<string>();
}
