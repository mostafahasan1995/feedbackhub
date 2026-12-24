import { HttpException, HttpStatus } from '@nestjs/common';

/** 429. The filter puts the number of seconds into the header "Retry-After". */
export class LimitReachedException extends HttpException {
  constructor(
    detail: string,
    errorCode: string,
    readonly retryAfter: number,
  ) {
    super(detail, HttpStatus.TOO_MANY_REQUESTS, { errorCode });
  }
}
