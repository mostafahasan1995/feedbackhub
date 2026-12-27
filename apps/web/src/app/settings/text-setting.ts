import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Icon } from '../layout/icon';
import { SaveState } from './settings-store';

/** Why a text is not good: a translation key, and what it needs. */
export interface Refusal {
  text: string;
  params?: Record<string, string>;
}

/** Stands for text that a number field shows but does not hand out. No check takes it. */
const NO_NUMBER = 'NaN';

/**
 * A setting that the user writes. It is saved when the field is left, or with Enter.
 * When the call fails, the text stays: nobody has to write it again.
 */
@Component({
  selector: 'app-text-setting',
  imports: [Icon, TranslocoPipe],
  template: `<div class="f">
    <label [attr.for]="name()" [class.sr]="quiet()">{{ label() | transloco: labelParams() }}</label>
    <input
      class="in"
      [id]="name()"
      [type]="type()"
      [attr.lang]="arabic() ? 'ar' : null"
      [attr.dir]="arabic() ? 'rtl' : null"
      [attr.placeholder]="placeholder() ? (placeholder() | transloco) : null"
      [attr.min]="min()"
      [attr.max]="max()"
      [attr.autocomplete]="autocomplete()"
      [attr.aria-invalid]="problem() ? true : null"
      [attr.aria-describedby]="name() + '-error' + (hint() ? ' ' + name() + '-hint' : '')"
      [value]="text()"
      (input)="typed.emit(field.value)"
      (change)="commit(field)"
      (blur)="leave(field)"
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
  readonly labelParams = input<Record<string, string>>({});
  /** The label is for screen readers only. */
  readonly quiet = input(false);
  readonly hint = input('');
  readonly type = input<'text' | 'number'>('text');
  readonly min = input<number>();
  readonly max = input<number>();
  readonly autocomplete = input('off');
  /** The text is in Arabic, whatever the language of the page is. */
  readonly arabic = input(false);
  /** A translation key. */
  readonly placeholder = input('');
  /** What is saved. */
  readonly value = input.required<string>();
  readonly state = input<SaveState>('saved');
  /** Makes one form out of the ways to write the same. */
  readonly tidy = input((text: string) => text.trim());
  readonly check = input.required<(text: string) => Refusal | undefined>();
  /** The text as it is being written. */
  readonly typed = output<string>();
  readonly write = output<string>();

  private readonly refusal = signal<Refusal | undefined>(undefined);
  protected readonly problem = computed(
    () => this.refusal() ?? (this.state() === 'failed' ? { text: 'settings.notSaved' } : undefined),
  );
  /**
   * What was saved or sent last. While a newer text is on its way, or did not arrive, the saved
   * one does not replace it.
   */
  protected readonly text = linkedSignal<{ value: string; state: SaveState }, string>({
    source: () => ({ value: this.value(), state: this.state() }),
    computation: ({ value, state }, before) =>
      state === 'saved' || !before ? value : before.value,
  });

  /**
   * The value of a number field is "" for text that is no number. When it was empty before, the
   * browser sees no change, neither when such text comes nor when it goes.
   */
  protected leave(field: HTMLInputElement): void {
    if (field.validity.badInput || this.refusal()) this.commit(field);
  }

  protected commit(field: HTMLInputElement): void {
    // The field says "" for such text, and "" can be a good answer.
    if (field.validity.badInput) {
      this.refusal.set(this.check()(NO_NUMBER));
      return;
    }
    const text = this.tidy()(field.value);
    if (text !== field.value) field.value = text;
    this.refusal.set(this.check()(text));
    if (this.refusal()) return;
    // Enter and then leaving the field are two events for one text.
    if (text === this.text() && this.state() !== 'failed') return;
    this.text.set(text);
    this.write.emit(text);
  }
}
