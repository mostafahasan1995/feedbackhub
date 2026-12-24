import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { showsItsOwnErrors } from '../api/api-error';
import { Loader } from '../api/loader';
import { FeedbackRequest } from '../requests/request';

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

/** The comments of one request, the oldest first. They live as long as the page. */
@Service({ autoProvided: false })
export class CommentStore extends Loader<string, RequestComment[]> {
  private readonly http: HttpClient;

  constructor() {
    const http = inject(HttpClient);
    super((requestId) =>
      http.get<RequestComment[]>(`/api/requests/${encodeURIComponent(requestId)}/comments`, {
        context: showsItsOwnErrors(),
      }),
    );
    this.http = http;
  }

  add(requestId: string, body: string): Observable<RequestComment> {
    return this.http
      .post<RequestComment>(`/api/requests/${requestId}/comments`, { body })
      .pipe(tap((comment) => this.update((comments) => [...comments, comment])));
  }

  edit(id: string, body: string): Observable<RequestComment> {
    return this.http
      .patch<RequestComment>(`/api/comments/${id}`, { body })
      .pipe(
        tap((saved) =>
          this.update((comments) =>
            comments.map((comment) => (comment.id === id ? saved : comment)),
          ),
        ),
      );
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`/api/comments/${id}`).pipe(tap(() => this.drop(id)));
  }

  /** Takes a comment off the screen that is not there any more. */
  drop(id: string): void {
    this.update((comments) => comments.filter((comment) => comment.id !== id));
  }
}
