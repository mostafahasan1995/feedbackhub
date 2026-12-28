import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { finalize } from 'rxjs';
import { ApiError } from '../api/api-error';
import { messageFor } from '../api/error-interceptor';
import { Session } from '../auth/session';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { AgoPipe, PluralPipe } from '../i18n/pipes';
import { Avatar } from '../layout/avatar';
import { Confirm } from '../layout/confirm';
import { Icon } from '../layout/icon';
import { KeepFocus } from '../layout/keep-focus';
import { Slide } from '../layout/slide';
import { State } from '../layout/state';
import { Messages } from '../messages/messages';
import { AuthorPipe } from '../requests/author';
import { FeedbackRequest } from '../requests/request';
import { CommentStore, RequestComment } from './comment-store';

/** The comments of a request, with the form for a new one. */
@Component({
  selector: 'app-comments',
  imports: [
    AgoPipe,
    AuthorPipe,
    Avatar,
    Confirm,
    Icon,
    KeepFocus,
    PluralPipe,
    Slide,
    State,
    TranslocoPipe,
  ],
  providers: [CommentStore],
  templateUrl: './comments.html',
})
export class Comments {
  readonly request = input.required<FeedbackRequest>();

  protected readonly session = inject(Session);
  protected readonly store = inject(CommentStore);
  private readonly bootstrap = inject(BootstrapStore);
  private readonly destroyed = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly messages = inject(Messages);
  private readonly requestId = computed(() => this.request().id);

  /** Without those that wait. Until the comments are there, the number that came with the request. */
  protected readonly count = computed(() => this.store.count(this.request().commentCount));
  protected readonly moreError = computed(() => {
    const error = this.store.moreError();
    return error && messageFor(error);
  });
  private readonly moreButton = viewChild<ElementRef<HTMLElement>>('more');
  /** What a screen reader says after "Load more". */
  protected readonly loaded = signal<{ shown: number; total: number } | undefined>(undefined);

  /** The user's comments wait for an admin. */
  protected readonly approval = computed(
    () => !this.session.isAdmin && this.bootstrap.data()?.settings['comments.requireApproval'],
  );
  protected readonly myName = computed(
    () => this.bootstrap.data()?.user.displayName ?? this.session.name,
  );

  /** The text of the new comment. */
  protected readonly text = signal('');
  /** The translation key of the message under the field. */
  protected readonly textError = signal('');
  protected readonly posting = signal(false);

  /** The id of the comment that the user edits. */
  protected readonly editing = signal('');
  protected readonly editError = signal('');
  protected readonly saving = signal(false);

  /** The id of the comment that the question is about. */
  private readonly doomed = signal('');
  protected readonly deleting = signal(false);

  constructor() {
    effect(() => {
      const id = this.requestId();
      untracked(() => {
        this.loaded.set(undefined);
        this.store.load(id);
      });
    });
    this.store.arrived.pipe(takeUntilDestroyed()).subscribe(({ first, shown, total }) => {
      this.loaded.set({ shown, total });
      // The keyboard goes on with what is new, unless the user is somewhere else by now.
      if (first && document.activeElement === this.moreButton()?.nativeElement)
        this.focus(`comment-${first}`);
    });
  }

  protected write(text: string): void {
    this.text.set(text);
    if (text.trim()) this.textError.set('');
  }

  protected post(event: Event, field: HTMLElement): void {
    event.preventDefault();
    if (this.posting()) return;
    const written = this.text();
    const body = written.trim();
    if (!body) {
      this.textError.set('comment.empty');
      field.focus();
      return;
    }
    this.posting.set(true);
    this.store
      .add(this.requestId(), body)
      .pipe(finalize(() => this.posting.set(false)))
      .subscribe({
        next: ({ status }) => {
          // What the user has typed meanwhile stays.
          this.text.update((text) =>
            text.startsWith(written) ? text.slice(written.length).trimStart() : text,
          );
          this.messages.show(status === 'pending' ? 'comment.sent' : 'comment.posted');
        },
        error: (error: ApiError) => this.textError.set(refusal(error)),
      });
  }

  protected edit(id: string): void {
    // The answer of the running call closes the form, so it must still be the same one.
    if (this.saving()) return;
    this.editError.set('');
    this.editing.set(id);
    this.focus('comment-edit');
  }

  protected stopEditing(): void {
    const id = this.editing();
    if (this.saving()) return;
    this.editing.set('');
    this.focus(`comment-edit-${id}`);
  }

  protected save(event: Event, id: string, field: HTMLTextAreaElement): void {
    event.preventDefault();
    if (this.saving()) return;
    const body = field.value.trim();
    if (!body) {
      this.editError.set('comment.emptyEdit');
      field.focus();
      return;
    }
    this.saving.set(true);
    this.store
      .edit(id, body)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: ({ status }) => {
          this.saving.set(false);
          this.stopEditing();
          this.messages.show(status === 'pending' ? 'comment.sent' : 'comment.saved');
        },
        error: (error: ApiError) => {
          if (error.status === 404) this.store.missing(id);
          this.editError.set(refusal(error));
        },
      });
  }

  protected ask(id: string, dialog: Confirm): void {
    this.doomed.set(id);
    dialog.open();
  }

  protected remove(dialog: Confirm): void {
    if (this.deleting()) return;
    const id = this.doomed();
    this.deleting.set(true);
    this.store
      .remove(id)
      .pipe(
        finalize(() => {
          this.deleting.set(false);
          dialog.close();
        }),
      )
      .subscribe({
        next: () => this.messages.show('comment.deleted'),
        // The interceptor has shown the message.
        error: (error: ApiError) => {
          if (error.status === 404) this.store.missing(id);
        },
      });
  }

  protected isMine(comment: RequestComment): boolean {
    return comment.author?.id === this.session.userId;
  }

  private focus(id: string): void {
    // The user has left while the call was running.
    if (this.destroyed.destroyed) return;
    afterNextRender(() => this.host.querySelector<HTMLElement>(`#${id}`)?.focus(), {
      injector: this.injector,
    });
  }
}

/** The interceptor stays silent when the API refuses a field, so the form says it. */
const refusal = (error: ApiError) => ('body' in error.fields ? 'comment.refused' : '');
