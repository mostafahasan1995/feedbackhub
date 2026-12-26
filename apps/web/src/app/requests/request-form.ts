import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ApiError } from '../api/api-error';
import { messageFor } from '../api/error-interceptor';
import { BootstrapStore } from '../bootstrap/bootstrap-store';
import { inTime, ListNamePipe } from '../i18n/pipes';
import { Icon } from '../layout/icon';
import { FeedbackRequest } from './request';
import { RequestDraft } from './requests-api';
import { Similar } from './similar';

type Field = keyof RequestDraft;

const FIELDS: readonly Field[] = ['title', 'description', 'categoryId'];

/** The API counts whole characters, so an emoji is one. */
const length = (text: string) => [...text.trim()].length;

const TEXTS = {
  new: { title: 'form.need', description: 'form.why', save: 'form.submit' },
  edit: { title: 'form.title', description: 'form.description', save: 'form.save' },
};

let forms = 0;

/** The fields of a request, for a new one and for an edit. The parent makes the call. */
@Component({
  selector: 'app-request-form',
  imports: [Icon, ListNamePipe, Similar, TranslocoPipe],
  templateUrl: './request-form.html',
})
export class RequestForm {
  /** What the fields start with. A new object starts them again. */
  readonly start = input.required<RequestDraft>();
  /** The category that the request has now. It stays a choice when it is retired. */
  readonly current = input<FeedbackRequest['category']>();
  readonly kind = input.required<'new' | 'edit'>();
  readonly busy = input(false);
  /** Why the last call failed. */
  readonly error = input<ApiError>();
  readonly save = output<RequestDraft>();
  readonly closed = output();

  /** The dialog for a new request can open over an edit, so an id must not come twice. */
  protected readonly id = `request-form-${++forms}`;
  protected readonly title = signal('');
  protected readonly description = signal('');
  protected readonly categoryId = signal('');

  private readonly refused = signal<ReadonlySet<Field>>(new Set());
  private readonly bootstrap = inject(BootstrapStore);
  private readonly transloco = inject(TranslocoService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  protected readonly texts = computed(() => TEXTS[this.kind()]);
  protected readonly categories = computed(() => {
    const active = this.bootstrap.data()?.categories ?? [];
    const current = this.current();
    return current && !active.some(({ id }) => id === current.id) ? [...active, current] : active;
  });

  /** The translation key of the message under each field, or nothing. */
  protected readonly messages = computed(() => {
    const refused = this.refused();
    return {
      title: refused.has('title') ? 'form.titleShort' : '',
      description: refused.has('description') ? 'form.descriptionShort' : '',
      categoryId: refused.has('categoryId') ? 'form.categoryMissing' : '',
    };
  });

  /** An error that belongs to no field. */
  protected readonly failure = computed(() => {
    const error = this.error();
    if (!error || FIELDS.some((field) => field in error.fields)) return undefined;
    if (error.status !== 429 || !error.retryAfter) return { text: messageFor(error), when: '' };
    return {
      text: 'form.limitUntil',
      when: inTime(error.retryAfter, this.transloco.activeLang()),
    };
  });

  constructor() {
    effect(() => {
      const { title, description, categoryId } = this.start();
      this.title.set(title);
      this.description.set(description);
      this.categoryId.set(categoryId);
      this.refused.set(new Set());
      untracked(() => this.focus('title'));
    });
    effect(() => {
      const fields = this.error()?.fields ?? {};
      const refused = FIELDS.filter((field) => field in fields);
      if (refused.length > 0) untracked(() => this.refuse(refused));
    });
  }

  protected write(field: Field, text: string): void {
    this[field].set(text);
    // The message goes as soon as the field is right, and comes only with the next submit.
    if (this.isGood(field))
      this.refused.update((refused) => new Set([...refused].filter((name) => name !== field)));
  }

  /** Radio buttons know no "readonly". An arrow key makes a click too, and the focus stays. */
  protected holdChoice(event: Event): void {
    if (this.busy()) event.preventDefault();
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const wrong = FIELDS.filter((field) => !this.isGood(field));
    this.refuse(wrong);
    if (wrong.length > 0) return;
    this.save.emit({
      title: this.title().trim(),
      description: this.description().trim(),
      categoryId: this.categoryId(),
    });
  }

  private isGood(field: Field): boolean {
    if (field === 'title') return length(this.title()) >= 8;
    if (field === 'description') return length(this.description()) >= 20;
    return this.categories().some(({ id }) => id === this.categoryId());
  }

  /** Shows the messages and puts the focus on the first wrong field. */
  private refuse(fields: Field[]): void {
    this.refused.set(new Set(fields));
    if (fields.length > 0) this.focus(fields[0]);
  }

  private focus(field: Field): void {
    afterNextRender(
      () => this.host.querySelector<HTMLElement>(`[data-field="${field}"]`)?.focus(),
      { injector: this.injector },
    );
  }
}
