import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { showsItsOwnErrors } from '../api/api-error';
import { Loader } from '../api/loader';
import { FeedbackRequest } from '../requests/request';
import { RequestsApi } from '../requests/requests-api';
import { Votes } from '../requests/votes';

/** The request on the request page. It lives as long as the page. */
@Service({ autoProvided: false })
export class RequestStore extends Loader<string, FeedbackRequest> {
  constructor() {
    const http = inject(HttpClient);
    const votes = inject(Votes);
    super((id) =>
      votes.load(
        http.get<FeedbackRequest>(`/api/requests/${encodeURIComponent(id)}`, {
          context: showsItsOwnErrors(),
        }),
        (request, latest) => latest(request),
      ),
    );
    votes.changed.pipe(takeUntilDestroyed()).subscribe(({ id, votes }) => this.change(id, votes));
    const api = inject(RequestsApi);
    api.gone.pipe(takeUntilDestroyed()).subscribe(({ id, error }) => {
      if (this.value()?.id === id) this.fail(error);
    });
    api.saved.pipe(takeUntilDestroyed()).subscribe(({ id, change }) => {
      this.change(id, change);
      // The answer that is on its way may have left the server before the save.
      if (this.busy() && this.query === id) this.load(id);
    });
  }

  /** Puts what has changed on the screen, if it still shows this request. */
  private change(id: string, change: Partial<FeedbackRequest>): void {
    this.update((shown) => (shown.id === id ? { ...shown, ...change } : shown));
  }
}
