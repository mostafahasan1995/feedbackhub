import { Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** A setting that is on or off. */
@Component({
  selector: 'app-switch',
  imports: [TranslocoPipe],
  template: `<div class="line2">
    <label [attr.for]="name()"
      >{{ label() | transloco }}<span>{{ text() | transloco }}</span></label
    >
    <input
      type="checkbox"
      class="sw"
      [id]="name()"
      [checked]="on()"
      (change)="turned.emit(box.checked)"
      #box
    />
  </div>`,
})
export class Switch {
  /** The id of the control on the page. */
  readonly name = input.required<string>();
  readonly label = input.required<string>();
  readonly text = input.required<string>();
  readonly on = input.required<boolean>();
  readonly turned = output<boolean>();
}
