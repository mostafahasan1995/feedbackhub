import { HttpClient } from '@angular/common/http';
import { inject, Service, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, Observable, of, Subject, switchMap, tap } from 'rxjs';
import { ApiError, showsItsOwnErrors } from '../api/api-error';
import { Loader } from '../api/loader';
import { FeedbackRequest } from '../requests/request';
import { RequestsApi } from '../requests/requests-api';

/** One comment, as every route of the API sends it. */
export interface RequestComment {
  id: string;
  body: string;
  /** `pending`: only its author and admins receive it. */
  status: 'visible' | 'pending';
  /** Null when the user was deleted. */
  author: FeedbackRequest['author'];
  createdAt: string;
  edited: boolean;
}

/** What `GET /api/requests/:id/comments` answers. */
export interface CommentPage {
  items: RequestComment[];
  /** All that this user may see, on every page. */
  total: number;
  /** Where the next page starts. Null: there is no more. */
  next: string | null;
}

const visible = ({ items }: CommentPage) =>
  items.filter(({ status }) => status === 'visible').length;

/** The order of the API. All times are written the same way, so they compare as text. */
const inOrder = (a: RequestComment, b: RequestComment) =>
  a.createdAt === b.createdAt ? (a.id < b.id ? -1 : 1) : a.createdAt < b.createdAt ? -1 : 1;

/** Each comment once, and the one of `newer` where both have it. */
function merge(older: RequestComment[], newer: RequestComment[]): RequestComment[] {
  const byId = new Map([...older, ...newer].map((comment) => [comment.id, comment]));
  return [...byId.values()].sort(inOrder);
}

const callFor = (http: HttpClient, requestId: string, params: { after?: string } = {}) =>
  http.get<CommentPage>(`/api/requests/${encodeURIComponent(requestId)}/comments`, {
    params,
    context: showsItsOwnErrors(),
  });

/**
 * The comments of one request, the oldest first and a page at a time. A new one of the user is
 * among them at once, also when others before it are not loaded. They live as long as the page.
 */
@Service({ autoProvided: false })
export class CommentStore extends Loader<string, CommentPage> {
  private readonly http: HttpClient;
  private readonly requests = inject(RequestsApi);
  private readonly pages = new Subject<'load' | 'stop'>();

  readonly loadingMore = signal(false);
  /** Why the next page did not come. What is loaded stays. */
  readonly moreError = signal<ApiError | undefined>(undefined);
  private readonly arrivals = new Subject<{ first?: string; shown: number; total: number }>();
  /** After each further page: the first comment that is new, and how many are on the screen. */
  readonly arrived = this.arrivals.asObservable();
  /** By how much the user has changed the number of visible comments since the page was opened. */
  private readonly changed = signal(0);

  constructor() {
    const http = inject(HttpClient);
    super((requestId) => callFor(http, requestId));
    this.http = http;
    this.pages
      .pipe(
        switchMap((what) => {
          const after = this.value()?.next;
          if (what === 'stop' || !after) return of(undefined);
          return callFor(http, this.query!, { after }).pipe(
            this.requests.noticesGone(this.query!),
            catchError((error: ApiError) => of(error)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((answer) => {
        this.loadingMore.set(false);
        if (answer instanceof ApiError) this.moreError.set(answer);
        else if (answer) this.append(answer);
      });
  }

  /** `before`: the number that came with the request. Exact as soon as everything is loaded. */
  count(before: number): number {
    const page = this.value();
    return page?.next === null ? visible(page) : before + this.changed();
  }

  override load(requestId: string): void {
    this.pages.next('stop');
    this.moreError.set(undefined);
    this.changed.set(0);
    super.load(requestId);
  }

  private append(page: CommentPage): void {
    const before = new Set(this.value()?.items.map(({ id }) => id));
    this.update(({ items }) => ({ ...page, items: merge(items, page.items) }));
    const shown = this.value()?.items.length ?? 0;
    this.arrivals.next({
      first: page.items.find(({ id }) => !before.has(id))?.id,
      shown,
      // One that is on the screen can be deleted by now: never "21 of 20".
      total: Math.max(page.total, shown),
    });
  }

  loadMore(): void {
    if (this.loadingMore()) return;
    this.moreError.set(undefined);
    this.loadingMore.set(true);
    this.pages.next('load');
  }

  add(requestId: string, body: string): Observable<RequestComment> {
    return this.http.post<RequestComment>(`/api/requests/${requestId}/comments`, { body }).pipe(
      this.requests.noticesGone(requestId),
      tap((comment) => this.change((items) => merge(items, [comment]))),
    );
  }

  edit(id: string, body: string): Observable<RequestComment> {
    return this.http
      .patch<RequestComment>(`/api/comments/${id}`, { body })
      .pipe(
        tap((saved) =>
          this.change((items) => items.map((comment) => (comment.id === id ? saved : comment))),
        ),
      );
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`/api/comments/${id}`).pipe(tap(() => this.drop(id)));
  }

  /** A call has found out that this comment is not there any more. Is the whole request gone? */
  missing(id: string): void {
    this.drop(id);
    callFor(this.http, this.query!)
      .pipe(this.requests.noticesGone(this.query!))
      .subscribe({ error: () => undefined });
  }

  private drop(id: string): void {
    this.change((items) => items.filter((comment) => comment.id !== id));
  }

  /** What the user has done. */
  private change(change: (items: RequestComment[]) => RequestComment[]): void {
    this.update((page) => {
      const items = change(page.items);
      const now = { ...page, items, total: page.total + items.length - page.items.length };
      this.changed.update((count) => count + visible(now) - visible(page));
      return now;
    });
    // The page that is on its way may have left the server before the change.
    if (this.loadingMore()) this.pages.next('load');
  }
}
