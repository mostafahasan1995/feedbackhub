import { HttpClient } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { showsItsOwnErrors } from '../api/api-error';
import { Loader } from '../api/loader';
import { RequestComment } from '../request-page/comment-store';

/** A comment that waits, with the request it belongs to. */
export interface QueuedComment extends RequestComment {
  /** The time of the last change. An approval sends it back: it is for this text only. */
  updatedAt: string;
  request: { id: string; title: string };
}

const versionOf = ({ id, updatedAt }: QueuedComment) => `${id} ${updatedAt}`;

/** The comments that wait for approval, the oldest first. */
@Service({ autoProvided: false })
export class QueueStore extends Loader<true, QueuedComment[]> {
  private readonly http: HttpClient;
  /** What is decided. An answer that was on its way before must not bring it back. */
  private readonly decided = signal<ReadonlySet<string>>(new Set());

  readonly rows = computed(() =>
    this.value()?.filter((comment) => !this.decided().has(versionOf(comment))),
  );

  constructor() {
    const http = inject(HttpClient);
    super(() =>
      http.get<QueuedComment[]>('/api/admin/comments', {
        params: { status: 'pending' },
        context: showsItsOwnErrors(),
      }),
    );
    this.http = http;
  }

  approve(comment: QueuedComment): Observable<unknown> {
    const { id, updatedAt } = comment;
    return this.http
      .post(
        `/api/admin/comments/${id}/approve`,
        { updatedAt },
        // A changed text needs a message of its own.
        { context: showsItsOwnErrors() },
      )
      .pipe(tap(() => this.drop(comment)));
  }

  remove(comment: QueuedComment): Observable<unknown> {
    return this.http
      .delete(`/api/comments/${comment.id}`, { context: showsItsOwnErrors() })
      .pipe(tap(() => this.drop(comment)));
  }

  /** Takes a comment off the screen that does not wait any more. */
  drop(comment: QueuedComment): void {
    this.decided.update((decided) => new Set(decided).add(versionOf(comment)));
  }
}
