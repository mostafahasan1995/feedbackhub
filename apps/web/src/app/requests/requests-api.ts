import { HttpClient } from '@angular/common/http';
import { inject, Service, signal } from '@angular/core';
import { MonoTypeOperatorFunction, Observable, Subject, tap } from 'rxjs';
import { showsItsOwnErrors } from '../api/api-error';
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

  create(draft: RequestDraft): Observable<FeedbackRequest> {
    // The form shows the errors: its dialog covers the messages at the edge of the screen.
    return this.http
      .post<FeedbackRequest>('/api/requests', draft, { context: showsItsOwnErrors() })
      .pipe(this.counted());
  }

  update(id: string, draft: RequestDraft): Observable<FeedbackRequest> {
    return this.http
      .patch<FeedbackRequest>(`/api/requests/${id}`, draft, { context: showsItsOwnErrors() })
      .pipe(
        this.counted(),
        tap(({ title, description, category, updatedAt }) =>
          this.saves.next({ id, change: { title, description, category, updatedAt } }),
        ),
      );
  }

  triage(id: string, change: TriageChange): Observable<FeedbackRequest> {
    return this.http.patch<FeedbackRequest>(`/api/admin/requests/${id}`, change).pipe(
      this.counted(),
      tap(({ status, pinned, updatedAt }) =>
        this.saves.next({ id, change: { status, pinned, updatedAt } }),
      ),
    );
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`/api/requests/${id}`).pipe(this.counted());
  }

  private counted<Answer>(): MonoTypeOperatorFunction<Answer> {
    return tap(() => this.changes.update((count) => count + 1));
  }
}
