import { HttpContext, HttpContextToken, HttpErrorResponse } from '@angular/common/http';

/** The code of a changing call that got no answer in time. The change may be saved. */
export const NO_ANSWER = 'no_answer';

/** What every failed API call throws. The body of the answer is application/problem+json. */
export class ApiError extends Error {
  constructor(
    /** The HTTP status, or 0 when there was no answer at all. */
    readonly status: number,
    /** The server's code, or `NO_ANSWER`. */
    readonly code: string,
    /** The server's explanation, in English. */
    readonly detail: string,
    /** The first message for each field that the server refused. */
    readonly fields: Readonly<Record<string, string>>,
    /** After how many seconds a refused call may come again. 0 when the server does not say. */
    readonly retryAfter = 0,
  ) {
    super(`${status} ${code}`);
  }

  /** `changes`: the call was to change something, not only to read. */
  static from(response: HttpErrorResponse, changes: boolean): ApiError {
    const problem = isRecord(response.error) ? response.error : {};
    const fields: Record<string, string> = {};
    for (const error of Array.isArray(problem['errors']) ? problem['errors'] : [])
      if (isRecord(error)) fields[text(error['field'])] ??= text(error['message']);
    return new ApiError(
      response.status,
      changes && isTimeout(response.error) ? NO_ANSWER : text(problem['code']),
      text(problem['detail']),
      fields,
      Number(response.headers.get('Retry-After')) || 0,
    );
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const isTimeout = (value: unknown) =>
  value instanceof DOMException && value.name === 'TimeoutError';
const text = (value: unknown) => (typeof value === 'string' ? value : '');

export const OWN_ERRORS = new HttpContextToken(() => false);

/** For a request whose screen shows the error itself: no message on top of it. */
export function showsItsOwnErrors(): HttpContext {
  return new HttpContext().set(OWN_ERRORS, true);
}
