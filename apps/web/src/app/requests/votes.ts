import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { defer, map, Observable, Subject } from 'rxjs';
import { FeedbackRequest } from './request';
import { RequestsApi } from './requests-api';

/** What `PUT` and `DELETE /api/requests/:id/vote` answer. */
export type VoteState = Pick<FeedbackRequest, 'voteCount' | 'hasVoted'>;

interface Known {
  votes: VoteState;
  /** When the API said so. `Infinity`: it has not said so yet. */
  since: number;
}

const votesOf = ({ voteCount, hasVoted }: VoteState): VoteState => ({ voteCount, hasVoted });

/** Puts the votes that this device knows into a request, when they are newer. */
type Latest = (request: FeedbackRequest) => FeedbackRequest;

/**
 * The user's votes. The screen changes at once and goes back when the call fails. Every store that
 * holds requests listens to `changed` and loads through `load`, so all screens say the same.
 */
@Service()
export class Votes {
  private readonly http = inject(HttpClient);
  private readonly api = inject(RequestsApi);
  private readonly changes = new Subject<{ id: string; votes: VoteState }>();
  readonly changed = this.changes.asObservable();

  /** For each request with a running call: whether the user wants the vote. */
  private readonly wanted = new Map<string, boolean>();
  /** For each request with a running call: what the API said last, to go back to. */
  private readonly saved = new Map<string, Known>();
  /** Counts loads and saved votes, to know which came first. */
  private clock = 0;
  /** The votes of each request that the user has pressed. */
  private readonly known = new Map<string, Known>();

  toggle({ id, voteCount, hasVoted }: FeedbackRequest): void {
    const running = this.wanted.has(id);
    this.wanted.set(id, !hasVoted);
    if (!running)
      this.saved.set(id, {
        votes: { voteCount, hasVoted },
        since: this.known.get(id)?.since ?? 0,
      });
    this.show(id, {
      votes: { voteCount: voteCount + (hasVoted ? -1 : 1), hasVoted: !hasVoted },
      since: Infinity,
    });
    // Two calls at the same time could arrive in the wrong order. The running one looks again.
    if (!running) this.send(id);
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
        // The screen shows what the user wants. If that fails, this answer is what counts.
        const saved = this.saved.get(request.id);
        if (saved && saved.since < asked)
          this.saved.set(request.id, { votes: votesOf(request), since: asked });
        return known && known.since > asked ? { ...request, ...known.votes } : request;
      };
      return call.pipe(map((answer) => change(answer, latest)));
    });
  }

  private send(id: string): void {
    const url = `/api/requests/${id}/vote`;
    const call = this.wanted.get(id)
      ? this.http.put<VoteState>(url, null)
      : this.http.delete<VoteState>(url);
    call.pipe(this.api.noticesGone(id)).subscribe({
      next: (now) => {
        this.saved.set(id, { votes: votesOf(now), since: ++this.clock });
        if (this.wanted.get(id) === now.hasVoted) this.end(id);
        else this.send(id);
      },
      // The interceptor has shown the message.
      error: () => this.end(id),
    });
  }

  private end(id: string): void {
    const saved = this.saved.get(id)!;
    this.wanted.delete(id);
    this.saved.delete(id);
    this.show(id, saved);
  }

  private show(id: string, known: Known): void {
    this.known.set(id, known);
    this.changes.next({ id, votes: known.votes });
  }
}
