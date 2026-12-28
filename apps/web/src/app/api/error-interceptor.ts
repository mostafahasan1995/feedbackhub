import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import Keycloak from 'keycloak-js';
import { catchError, throwError, timeout } from 'rxjs';
import { Messages } from '../messages/messages';
import { ApiError, NO_ANSWER, OWN_ERRORS, SIGNED_OUT } from './api-error';

/** Our own codes say more than the status. */
const CODES: Record<string, string> = {
  [NO_ANSWER]: 'errors.noAnswer',
  [SIGNED_OUT]: 'errors.signedOut',
};

const TEXTS: Record<number, string> = {
  0: 'errors.offline',
  // Still signed in, but the token could not be renewed: Keycloak did not answer.
  401: 'errors.server',
  403: 'errors.forbidden',
  404: 'errors.notFound',
  409: 'errors.conflict',
  429: 'errors.tooMany',
};

/** In milliseconds. Without it, a call whose answer never comes keeps its button busy for minutes. */
const PATIENCE = 30_000;

/** The translation key of the message for a failed call. */
export const messageFor = ({ status, code }: ApiError): string =>
  CODES[code] ?? TEXTS[status] ?? (status >= 500 ? 'errors.server' : 'errors.unknown');

/**
 * Turns a failed call, and one without an answer, into an `ApiError` and tells the user, once.
 * Two kinds stay silent: field errors, which the form shows, and requests marked with
 * `showsItsOwnErrors()`.
 */
export const errorInterceptor: HttpInterceptorFn = (request, next) => {
  const messages = inject(Messages);
  const keycloak = inject(Keycloak);
  return next(request.clone({ timeout: PATIENCE })).pipe(
    // The wait for a fresh token comes before the call and has no limit of its own. The first event
    // says that the call was sent. Without it nothing was, so "try again" is right.
    timeout({
      first: PATIENCE,
      with: () => throwError(() => new HttpErrorResponse({ url: request.url })),
    }),
    catchError((response: unknown) => {
      if (!(response instanceof HttpErrorResponse)) return throwError(() => response);
      const error = ApiError.from(
        response,
        !['GET', 'HEAD'].includes(request.method),
        keycloak.authenticated,
      );
      const hasFields = Object.keys(error.fields).length > 0;
      if (!hasFields && !request.context.get(OWN_ERRORS)) messages.show(messageFor(error));
      return throwError(() => error);
    }),
  );
};
