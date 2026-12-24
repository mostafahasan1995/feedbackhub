import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { showsItsOwnErrors } from '../api/api-error';
import { Loader } from '../api/loader';
import { RequestPage } from '../requests/request';

/** The page of requests that the board shows. It lives as long as the board. */
@Service({ autoProvided: false })
export class RequestList extends Loader<Record<string, string>, RequestPage> {
  constructor() {
    const http = inject(HttpClient);
    super((params) =>
      http.get<RequestPage>('/api/requests', { params, context: showsItsOwnErrors() }),
    );
  }
}
