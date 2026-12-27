import { Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { isolated } from '../i18n/isolated';
import { ListNamePipe, Named } from '../i18n/pipes';

/**
 * One option of a list. `text` is a translation key, `name` is shown as it is, and `listName` is
 * a category or a status, whose name depends on the language of the page.
 */
export interface Option {
  value: string;
  text?: string;
  name?: string;
  listName?: Named;
}

/** A setting with a few possible values. */
@Component({
  selector: 'app-choice',
  imports: [ListNamePipe, TranslocoPipe],
  template: `<div class="f">
    <label [attr.for]="name()" [class.sr]="quiet()">{{ label() | transloco: labelParams() }}</label>
    <select class="in" [id]="name()" (change)="chosen.emit(select.value)" #select>
      @for (option of options(); track option.value) {
        <option [value]="option.value" [selected]="option.value === value()">
          @if (option.text) {
            {{ option.text | transloco }}
          } @else if (option.listName) {
            {{ isolated(option.listName | listName) }}
          } @else {
            {{ option.name }}
          }
        </option>
      }
    </select>
  </div>`,
})
export class Choice {
  /** The id of the control on the page. */
  readonly name = input.required<string>();
  readonly label = input.required<string>();
  readonly labelParams = input<Record<string, string>>({});
  /** The label is for screen readers only. */
  readonly quiet = input(false);
  readonly options = input.required<readonly Option[]>();
  readonly value = input.required<string>();
  readonly chosen = output<string>();

  protected readonly isolated = isolated;
}
