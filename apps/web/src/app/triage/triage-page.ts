import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { finalize } from 'rxjs';
import { ApiError } from '../api/api-error';
import { messageFor } from '../api/error-interceptor';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { Confirm } from '../layout/confirm';
import { Icon } from '../layout/icon';
import { KeepFocus } from '../layout/keep-focus';
import { Slide } from '../layout/slide';
import { State } from '../layout/state';
import { Messages } from '../messages/messages';
import { AuthorPipe } from '../requests/author';
import { QueuedComment, QueueStore } from './queue-store';

/** For admins: the comments that wait for approval. */
@Component({
  selector: 'app-triage-page',
  imports: [AuthorPipe, Confirm, Icon, KeepFocus, RouterLink, Slide, State, TranslocoPipe],
  providers: [QueueStore],
  templateUrl: './triage-page.html',
})
export class TriagePage {
  protected readonly store = inject(QueueStore);
  private readonly bootstrap = inject(BootstrapStore);
  private readonly messages = inject(Messages);

  protected readonly approval = computed(
    () => this.bootstrap.data()?.settings['comments.requireApproval'],
  );
  /** The ids of the comments whose approval is on its way. */
  protected readonly busy = signal<ReadonlySet<string>>(new Set());

  /** The comment that the question is about. */
  private doomed?: QueuedComment;
  protected readonly deleting = signal(false);

  constructor() {
    this.store.load(true);
  }

  protected approve(comment: QueuedComment): void {
    const { id } = comment;
    if (this.busy().has(id)) return;
    this.busy.update((ids) => new Set(ids).add(id));
    this.store
      .approve(comment)
      .pipe(finalize(() => this.busy.update((ids) => new Set([...ids].filter((i) => i !== id)))))
      .subscribe({
        next: () => this.messages.show('queue.approved'),
        error: (error: ApiError) => {
          if (error.code !== 'comment_changed') return this.failed(comment, error);
          this.messages.show('queue.changed');
          this.store.load(true);
        },
      });
  }

  protected ask(comment: QueuedComment, dialog: Confirm): void {
    this.doomed = comment;
    dialog.open();
  }

  protected remove(dialog: Confirm): void {
    const comment = this.doomed;
    if (!comment || this.deleting()) return;
    this.deleting.set(true);
    this.store
      .remove(comment)
      .pipe(
        finalize(() => {
          this.deleting.set(false);
          dialog.close();
        }),
      )
      .subscribe({
        next: () => this.messages.show('comment.deleted'),
        error: (error: ApiError) => this.failed(comment, error),
      });
  }

  private failed(comment: QueuedComment, error: ApiError): void {
    if (error.status === 404) this.store.drop(comment);
    this.messages.show(messageFor(error));
  }
}
