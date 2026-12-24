import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { FeedbackRequest } from './request';

/** What `PUT` and `DELETE /api/requests/:id/vote` answer. */
export type VoteState = Pick<FeedbackRequest, 'voteCount' | 'hasVoted'>;

/** Puts new votes on the screen, wherever this request is shown. */
type Show = (id: string, votes: VoteState) => void;

/** The user's votes. The screen changes at once and goes back when the call fails. */
@Service()
export class Votes {
  private readonly http = inject(HttpClient);
  /** For each request with a running call: whether the user wants the vote. */
  private readonly wanted = new Map<string, boolean>();

  toggle({ id, voteCount, hasVoted }: FeedbackRequest, show: Show): void {
    const running = this.wanted.has(id);
    this.wanted.set(id, !hasVoted);
    show(id, { voteCount: voteCount + (hasVoted ? -1 : 1), hasVoted: !hasVoted });
    // Two calls at the same time could arrive in the wrong order. The running one looks again.
    if (!running) this.send(id, { voteCount, hasVoted }, show);
  }

  private send(id: string, saved: VoteState, show: Show): void {
    const url = `/api/requests/${id}/vote`;
    const call = this.wanted.get(id)
      ? this.http.put<VoteState>(url, null)
      : this.http.delete<VoteState>(url);
    call.subscribe({
      next: (now) => {
        if (this.wanted.get(id) === now.hasVoted) this.end(id, now, show);
        else this.send(id, now, show);
      },
      // The interceptor has shown the message.
      error: () => this.end(id, saved, show),
    });
  }

  private end(id: string, votes: VoteState, show: Show): void {
    this.wanted.delete(id);
    show(id, votes);
  }
}
