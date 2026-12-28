import { HttpClient } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { showsItsOwnErrors } from '../api/api-error';
import { Loading } from '../api/loading';
import { changed, RequestPage } from '../requests/request';
import { Votes } from '../requests/votes';

/** What the blue band above the list says: how many requests are open, and the five most voted. */
@Service({ autoProvided: false })
export class OpenRequests {
  private readonly http = inject(HttpClient);
  private readonly votes = inject(Votes);
  private readonly loading = inject(Loading);
  private readonly page = signal<RequestPage | undefined>(undefined);

  /** `undefined` until the answer is there, and when it failed: the list below shows the error. */
  readonly total = computed(() => this.page()?.total);
  readonly mostVoted = computed(() =>
    // The API puts pinned requests first, whatever their votes. The chart is about votes only.
    [...(this.page()?.items ?? [])].sort((a, b) => b.voteCount - a.voteCount).slice(0, 5),
  );

  constructor() {
    this.votes.changed
      .pipe(takeUntilDestroyed())
      .subscribe(({ id, votes }) => this.page.update((page) => page && changed(page, id, votes)));
  }

  load(): void {
    // The largest page, so that the five are right until more than 45 open requests are pinned.
    const params = { open: true, sort: 'top', pageSize: 50 };
    this.votes
      .load(
        this.http.get<RequestPage>('/api/requests', { params, context: showsItsOwnErrors() }),
        (page, latest) => ({ ...page, items: page.items.map(latest) }),
      )
      .pipe(this.loading.track())
      .subscribe({ next: (page) => this.page.set(page), error: () => undefined });
  }
}
