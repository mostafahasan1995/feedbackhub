import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { Messages } from '../messages/messages';
import { ApiError, OWN_ERRORS } from './api-error';

const TEXTS: Record<number, string> = {
  0: 'errors.offline',
  401: 'errors.signedOut',
  403: 'errors.forbidden',
  404: 'errors.notFound',
  409: 'errors.conflict',
  429: 'errors.tooMany',
};

/** In milliseconds. Without it, a call whose answer never comes keeps its button busy for minutes. */
const PATIENCE = 30_000;

/** The translation key of the message for a failed call. */
export const messageFor = ({ status }: ApiError): string =>
  TEXTS[status] ?? (status >= 500 ? 'errors.server' : 'errors.unknown');

/**
 * Turns a failed call, and one without an answer, into an `ApiError` and tells the user, once.
 * Two kinds stay silent: field errors, which the form shows, and requests marked with
 * `showsItsOwnErrors()`.
 */
export const errorInterceptor: HttpInterceptorFn = (request, next) => {
  const messages = inject(Messages);
  return next(request.clone({ timeout: PATIENCE })).pipe(
    catchError((response: unknown) => {
      if (!(response instanceof HttpErrorResponse)) return throwError(() => response);
      const error = ApiError.from(response);
      const hasFields = Object.keys(error.fields).length > 0;
      if (!hasFields && !request.context.get(OWN_ERRORS)) messages.show(messageFor(error));
      return throwError(() => error);
    }),
  );
};
