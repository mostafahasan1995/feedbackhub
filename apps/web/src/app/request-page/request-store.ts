import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { showsItsOwnErrors } from '../api/api-error';
import { Loader } from '../api/loader';
import { FeedbackRequest } from '../requests/request';

/** The request on the request page. It lives as long as the page. */
@Service({ autoProvided: false })
export class RequestStore extends Loader<string, FeedbackRequest> {
  constructor() {
    const http = inject(HttpClient);
    super((id) =>
      http.get<FeedbackRequest>(`/api/requests/${encodeURIComponent(id)}`, {
        context: showsItsOwnErrors(),
      }),
    );
  }
}
