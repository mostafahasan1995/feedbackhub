import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { showsItsOwnErrors } from '../api/api-error';
import { Loader } from '../api/loader';
import { changed, RequestPage } from '../requests/request';
import { Votes } from '../requests/votes';

/** The page of requests that the board shows. It lives as long as the board. */
@Service({ autoProvided: false })
export class RequestList extends Loader<Record<string, string>, RequestPage> {
  constructor() {
    const http = inject(HttpClient);
    const votes = inject(Votes);
    super((params) =>
      votes.load(
        http.get<RequestPage>('/api/requests', { params, context: showsItsOwnErrors() }),
        (page, latest) => ({ ...page, items: page.items.map(latest) }),
      ),
    );
    votes.changed
      .pipe(takeUntilDestroyed())
      .subscribe(({ id, votes }) => this.update((page) => changed(page, id, votes)));
  }
}
