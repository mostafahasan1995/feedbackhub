import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { finalize } from 'rxjs';
import { ApiError } from '../api/api-error';
import { messageFor } from '../api/error-interceptor';
import { AgoPipe } from '../i18n/pipes';
import { Confirm } from '../layout/confirm';
import { Icon } from '../layout/icon';
import { KeepFocus } from '../layout/keep-focus';
import { Slide } from '../layout/slide';
import { State } from '../layout/state';
import { Messages } from '../messages/messages';
import { InvitationStore } from './invitation-store';

/** Only a first look for a slip of the finger. The API decides. */
const LOOKS_RIGHT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Who may register while the policy is "Invited people only". */
@Component({
  selector: 'app-invitations',
  imports: [AgoPipe, Confirm, Icon, KeepFocus, RouterLink, Slide, State, TranslocoPipe],
  providers: [InvitationStore],
  templateUrl: './invitations.html',
})
export class Invitations {
  protected readonly store = inject(InvitationStore);
  private readonly messages = inject(Messages);

  /** The translation key of the message under the field. */
  protected readonly problem = signal('');
  protected readonly adding = signal(false);

  /** The id of the invitation that the question is about. */
  private doomed = '';
  protected readonly removing = signal(false);

  constructor() {
    this.store.load(true);
  }

  protected add(event: Event, field: HTMLInputElement): void {
    event.preventDefault();
    if (this.adding()) return;
    const written = field.value;
    const email = written.trim();
    if (!LOOKS_RIGHT.test(email)) return this.refuse('invite.wrong', field);
    this.adding.set(true);
    this.store
      .add(email)
      .pipe(finalize(() => this.adding.set(false)))
      .subscribe({
        next: () => {
          // The next address may be there already.
          if (field.value === written) field.value = '';
          this.messages.show('invite.added');
        },
        error: (error: ApiError) => {
          if (error.code === 'already_invited') this.refuse('invite.taken', field);
          else if ('email' in error.fields) this.refuse('invite.wrong', field);
          else this.messages.show(messageFor(error));
        },
      });
  }

  protected ask(id: string, dialog: Confirm): void {
    this.doomed = id;
    dialog.open();
  }

  protected remove(dialog: Confirm): void {
    if (this.removing()) return;
    const id = this.doomed;
    this.removing.set(true);
    this.store
      .remove(id)
      .pipe(
        finalize(() => {
          this.removing.set(false);
          dialog.close();
        }),
      )
      .subscribe({
        next: () => this.messages.show('invite.removed'),
        // The interceptor has shown the message.
        error: (error: ApiError) => {
          if (error.status === 404) this.store.drop(id);
        },
      });
  }

  private refuse(problem: string, field: HTMLInputElement): void {
    this.problem.set(problem);
    field.focus();
  }
}
