import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { defer, map, Observable, Subject } from 'rxjs';
import { FeedbackRequest } from './request';

/** What `PUT` and `DELETE /api/requests/:id/vote` answer. */
export type VoteState = Pick<FeedbackRequest, 'voteCount' | 'hasVoted'>;

/** Puts the votes that this device knows into a request, when they are newer. */
type Latest = (request: FeedbackRequest) => FeedbackRequest;

/**
 * The user's votes. The screen changes at once and goes back when the call fails. Every store that
 * holds requests listens to `changed` and loads through `load`, so all screens say the same.
 */
@Service()
export class Votes {
  private readonly http = inject(HttpClient);
  private readonly changes = new Subject<{ id: string; votes: VoteState }>();
  readonly changed = this.changes.asObservable();

  /** For each request with a running call: whether the user wants the vote. */
  private readonly wanted = new Map<string, boolean>();
  /** Counts loads and saved votes, to know which came first. */
  private clock = 0;
  /** The votes of each request that the user has pressed, and when the API confirmed them. */
  private readonly known = new Map<string, { votes: VoteState; since: number }>();

  toggle({ id, voteCount, hasVoted }: FeedbackRequest): void {
    const running = this.wanted.has(id);
    this.wanted.set(id, !hasVoted);
    this.show(id, { voteCount: voteCount + (hasVoted ? -1 : 1), hasVoted: !hasVoted }, Infinity);
    // Two calls at the same time could arrive in the wrong order. The running one looks again.
    if (!running) this.send(id, { voteCount, hasVoted });
  }

  /** For calls that read requests: an answer that left before a vote was saved does not know it. */
  load<Answer>(
    call: Observable<Answer>,
    change: (answer: Answer, latest: Latest) => Answer,
  ): Observable<Answer> {
    return defer(() => {
      const asked = ++this.clock;
      const latest: Latest = (request) => {
        const known = this.known.get(request.id);
        return known && known.since > asked ? { ...request, ...known.votes } : request;
      };
      return call.pipe(map((answer) => change(answer, latest)));
    });
  }

  private send(id: string, saved: VoteState): void {
    const url = `/api/requests/${id}/vote`;
    const call = this.wanted.get(id)
      ? this.http.put<VoteState>(url, null)
      : this.http.delete<VoteState>(url);
    call.subscribe({
      next: (now) => {
        if (this.wanted.get(id) === now.hasVoted) this.end(id, now);
        else this.send(id, now);
      },
      // The interceptor has shown the message.
      error: () => this.end(id, saved),
    });
  }

  private end(id: string, votes: VoteState): void {
    this.wanted.delete(id);
    this.show(id, votes, ++this.clock);
  }

  private show(id: string, { voteCount, hasVoted }: VoteState, since: number): void {
    const votes = { voteCount, hasVoted };
    this.known.set(id, { votes, since });
    this.changes.next({ id, votes });
  }
}
