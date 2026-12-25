import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Session } from '../auth/session';
import { Icon } from '../layout/icon';

/** The same in every language, so nobody deletes an account by pressing Enter twice. */
const WORD = 'DELETE';

@Component({
  selector: 'app-delete-account',
  imports: [Icon, TranslocoPipe],
  template: `<section class="set" aria-labelledby="my-end">
    <div>
      <h2 id="my-end">{{ 'preferences.delete' | transloco }}</h2>
      <p>{{ 'preferences.deleteText' | transloco }}</p>
    </div>
    <form class="fields" novalidate (submit)="remove($event, field)">
      <div class="f">
        <label for="delete-word">{{ 'preferences.deleteWord' | transloco: { word } }}</label>
        <input
          class="in"
          id="delete-word"
          autocomplete="off"
          aria-describedby="delete-word-error"
          [attr.aria-invalid]="wrong() ? true : null"
          [readOnly]="busy()"
          (input)="wrong.set(false)"
          #field
        />
        <!-- Always there, so that a screen reader reads what comes into it. -->
        <span class="err" id="delete-word-error" role="alert">
          @if (wrong()) {
            <app-icon name="warn" />{{ 'preferences.deleteWrong' | transloco: { word } }}
          }
        </span>
      </div>
      <div>
        <button class="btn danger" [class.busy]="busy()" [attr.aria-disabled]="busy() || null">
          <app-icon [name]="busy() ? 'load' : 'trash'" />{{
            'preferences.deleteAction' | transloco
          }}
        </button>
      </div>
    </form>
  </section>`,
})
export class DeleteAccount {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);

  protected readonly word = WORD;
  protected readonly wrong = signal(false);
  protected readonly busy = signal(false);

  protected remove(event: Event, field: HTMLInputElement): void {
    event.preventDefault();
    if (this.busy()) return;
    this.wrong.set(field.value.trim() !== WORD);
    if (this.wrong()) {
      field.focus();
      return;
    }
    this.busy.set(true);
    // Goes on when the user leaves the page: afterwards there is no account to stay with.
    this.http.delete('/api/me').subscribe({
      next: () => this.session.signOut(),
      // The interceptor has shown the message.
      error: () => this.busy.set(false),
    });
  }
}
