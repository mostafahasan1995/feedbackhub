import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { finalize } from 'rxjs';
import { ApiError } from '../api/api-error';
import { Session } from '../auth/session';
import { LastView } from '../board/last-view';
import { AgoPipe, ListNamePipe } from '../i18n/pipes';
import { Avatar } from '../layout/avatar';
import { Confirm } from '../layout/confirm';
import { Icon } from '../layout/icon';
import { KeepFocus } from '../layout/keep-focus';
import { State } from '../layout/state';
import { Messages } from '../messages/messages';
import { Byline } from '../requests/byline';
import { RequestForm } from '../requests/request-form';
import { FeedbackRequest } from '../requests/request';
import { RequestDraft, RequestsApi } from '../requests/requests-api';
import { StatusName } from '../requests/status-name';
import { Vote } from '../requests/vote';
import { Votes } from '../requests/votes';
import { Comments } from './comments';
import { Progress } from './progress';
import { RequestStore } from './request-store';
import { Triage } from './triage';

@Component({
  selector: 'app-request-page',
  imports: [
    AgoPipe,
    Avatar,
    Byline,
    Comments,
    Confirm,
    Icon,
    KeepFocus,
    ListNamePipe,
    Progress,
    RequestForm,
    RouterLink,
    State,
    StatusName,
    TranslocoPipe,
    Triage,
    Vote,
  ],
  providers: [RequestStore],
  templateUrl: './request-page.html',
})
export class RequestPage {
  protected readonly store = inject(RequestStore);
  private readonly api = inject(RequestsApi);
  private readonly destroyed = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly messages = inject(Messages);
  private readonly router = inject(Router);
  protected readonly session = inject(Session);
  protected readonly lastView = inject(LastView);

  private readonly votes = inject(Votes);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  private readonly editButton = viewChild<ElementRef<HTMLElement>>('editButton');

  protected readonly isMine = computed(
    () => this.store.value()?.author?.id === this.session.userId,
  );

  /** What the form starts with. `undefined`: the user is reading. */
  protected readonly editing = signal<RequestDraft | undefined>(undefined);
  protected readonly saving = signal(false);
  protected readonly saveError = signal<ApiError | undefined>(undefined);
  protected readonly deleting = signal(false);

  constructor() {
    effect(() => {
      const id = this.params().get('id') ?? '';
      untracked(() => {
        this.editing.set(undefined);
        this.store.load(id);
      });
    });
  }

  protected toggleVote(request: FeedbackRequest): void {
    this.votes.toggle(request);
  }

  protected edit(): void {
    const request = this.store.value();
    if (!request) return;
    const { title, description, category } = request;
    this.saveError.set(undefined);
    this.editing.set({ title, description, categoryId: category.id });
  }

  protected stopEditing(): void {
    if (this.saving()) return;
    this.editing.set(undefined);
    afterNextRender(() => this.editButton()?.nativeElement.focus(), { injector: this.injector });
  }

  protected save(id: string, draft: RequestDraft): void {
    if (this.saving()) return;
    const before = this.editing();
    const fields = Object.keys(draft) as (keyof RequestDraft)[];
    const changed = fields.filter((field) => draft[field] !== before?.[field]);
    if (changed.length === 0) return this.stopEditing();
    this.saving.set(true);
    this.saveError.set(undefined);
    // Goes on when the user leaves the page, and the message comes there.
    const change = Object.fromEntries(changed.map((field) => [field, draft[field]]));
    this.api.update(id, change).subscribe({
      next: () => {
        this.saving.set(false);
        if (this.isOpen(id)) this.stopEditing();
        this.messages.show('request.saved');
      },
      error: (error: ApiError) => {
        this.saving.set(false);
        if (this.isOpen(id)) this.saveError.set(error);
        else this.messages.show('request.notSaved');
      },
    });
  }

  protected remove(id: string, dialog: Confirm): void {
    if (this.deleting()) return;
    this.deleting.set(true);
    this.api
      .remove(id)
      .pipe(
        finalize(() => {
          this.deleting.set(false);
          dialog.close();
        }),
      )
      .subscribe({
        next: () => {
          this.messages.show('request.deleted');
          if (this.isOpen(id)) void this.router.navigateByUrl('/');
        },
        // The interceptor has shown the message.
        error: () => undefined,
      });
  }

  /** False when the user has gone to another page while a call was running. */
  private isOpen(id: string): boolean {
    return !this.destroyed.destroyed && this.store.value()?.id === id;
  }
}
