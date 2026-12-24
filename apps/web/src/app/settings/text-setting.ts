import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Icon } from '../layout/icon';

/** Why a text is not good: a translation key, and what it needs. */
export interface Refusal {
  text: string;
  params?: Record<string, string>;
}

/**
 * A setting that the user writes. It is saved when the field is left, or with Enter.
 * When the call fails, the text stays: nobody has to write it again.
 */
@Component({
  selector: 'app-text-setting',
  imports: [Icon, TranslocoPipe],
  template: `<div class="f">
    <label [attr.for]="name()">{{ label() | transloco }}</label>
    <input
      class="in"
      [id]="name()"
      [type]="type()"
      [attr.min]="min()"
      [attr.max]="max()"
      [attr.maxlength]="longest()"
      [attr.autocomplete]="autocomplete()"
      [attr.aria-invalid]="problem() ? true : null"
      [attr.aria-describedby]="name() + '-error' + (hint() ? ' ' + name() + '-hint' : '')"
      [value]="text()"
      (change)="commit(field)"
      (keydown.enter)="commit(field)"
      #field
    />
    @if (hint()) {
      <span class="hint" [id]="name() + '-hint'">{{ hint() | transloco }}</span>
    }
    <!-- Always there, so that a screen reader reads what comes into it. -->
    <span class="err" [id]="name() + '-error'" role="alert">
      @if (problem(); as problem) {
        <app-icon name="warn" />{{ problem.text | transloco: problem.params }}
      }
    </span>
  </div>`,
})
export class TextSetting {
  /** The id of the control on the page. */
  readonly name = input.required<string>();
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly type = input<'text' | 'number'>('text');
  readonly min = input<number>();
  readonly max = input<number>();
  readonly longest = input<number>();
  readonly autocomplete = input('off');
  /** What is saved. */
  readonly value = input.required<string>();
  /** The last call for this setting failed. */
  readonly failed = input(false);
  /** Makes one form out of the ways to write the same. */
  readonly tidy = input((text: string) => text.trim());
  readonly check = input.required<(text: string) => Refusal | undefined>();
  readonly write = output<string>();

  private readonly refusal = signal<Refusal | undefined>(undefined);
  protected readonly problem = computed(
    () => this.refusal() ?? (this.failed() ? { text: 'settings.notSaved' } : undefined),
  );
  /** What was saved or sent last. An answer that brings the same text does not touch the field. */
  protected readonly text = linkedSignal(() => this.value());

  protected commit(field: HTMLInputElement): void {
    const text = this.tidy()(field.value);
    if (text !== field.value) field.value = text;
    this.refusal.set(this.check()(text));
    if (this.refusal()) return;
    // Enter and then leaving the field are two events for one text.
    if (text === this.text() && !this.failed()) return;
    this.text.set(text);
    this.write.emit(text);
  }
}
