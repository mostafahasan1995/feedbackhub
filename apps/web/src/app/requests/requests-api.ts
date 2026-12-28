import { HttpClient } from '@angular/common/http';
import { inject, Service, signal } from '@angular/core';
import {
  catchError,
  concatMap,
  EMPTY,
  groupBy,
  mergeMap,
  MonoTypeOperatorFunction,
  Observable,
  Subject,
  tap,
} from 'rxjs';
import { ApiError, showsItsOwnErrors } from '../api/api-error';
import { FeedbackRequest } from './request';

/** What a user writes. */
export interface RequestDraft {
  title: string;
  description: string;
  categoryId: string;
}

/** What an admin changes, one at a time. */
export type TriageChange = { statusId: string } | { pinned: boolean };

/** The calls that change a request. */
@Service()
export class RequestsApi {
  private readonly http = inject(HttpClient);
  private readonly changes = signal(0);

  /** Grows with every call that worked. A board that is open loads again. */
  readonly version = this.changes.asReadonly();

  private readonly saves = new Subject<{ id: string; change: Partial<FeedbackRequest> }>();
  /**
   * What a call has saved. A request page listens, also one that was opened after the call.
   * Only the saved fields: the rest of the answer can be older than what the screen knows by now.
   */
  readonly saved = this.saves.asObservable();

  private readonly missing = new Subject<{ id: string; error: ApiError }>();
  /** A call has found out that this request is deleted. A request page listens. */
  readonly gone = this.missing.asObservable();

  /** Changes of requests that are there already. */
  private readonly queue = new Subject<{ id: string; call: Observable<unknown> }>();

  constructor() {
    // An older answer must not come last, also when the page was left and opened again meanwhile.
    // So the changes of one request go one after the other. Those of another one do not wait.
    this.queue
      .pipe(
        groupBy(({ id }) => id),
        mergeMap((ofOne) =>
          ofOne.pipe(concatMap(({ call }) => call.pipe(catchError(() => EMPTY)))),
        ),
      )
      .subscribe();
  }

  create(draft: RequestDraft): Observable<FeedbackRequest> {
    // The form shows the errors: its dialog covers the messages at the edge of the screen.
    return this.http
      .post<FeedbackRequest>('/api/requests', draft, { context: showsItsOwnErrors() })
      .pipe(this.counted());
  }

  /** Only what the user has changed: another change can still be on its way. */
  update(id: string, draft: Partial<RequestDraft>): Observable<FeedbackRequest> {
    const call = this.http
      .patch<FeedbackRequest>(`/api/requests/${id}`, draft, { context: showsItsOwnErrors() })
      .pipe(
        this.noticesGone(id),
        this.counted(),
        tap(({ title, description, category, updatedAt }) =>
          this.saves.next({ id, change: { title, description, category, updatedAt } }),
        ),
      );
    return this.inTurn(id, call);
  }

  triage(id: string, change: TriageChange): Observable<FeedbackRequest> {
    const call = this.http.patch<FeedbackRequest>(`/api/admin/requests/${id}`, change).pipe(
      this.noticesGone(id),
      this.counted(),
      tap(({ status, pinned, updatedAt }) =>
        this.saves.next({ id, change: { status, pinned, updatedAt } }),
      ),
    );
    return this.inTurn(id, call);
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`/api/requests/${id}`).pipe(this.noticesGone(id), this.counted());
  }

  /** For every call about one request, also those of votes and comments: a 404 says it is deleted. */
  noticesGone<Answer>(id: string): MonoTypeOperatorFunction<Answer> {
    return tap({
      error: (error: ApiError) => {
        if (error.status === 404) this.missing.next({ id, error });
      },
    });
  }

  /** Sends the call when the ones before it, for the same request, are done. Nobody can take it back. */
  private inTurn<Answer>(id: string, call: Observable<Answer>): Observable<Answer> {
    return new Observable((caller) => this.queue.next({ id, call: call.pipe(tap(caller)) }));
  }

  private counted<Answer>(): MonoTypeOperatorFunction<Answer> {
    return tap(() => this.changes.update((count) => count + 1));
  }
}
