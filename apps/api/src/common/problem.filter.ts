import { STATUS_CODES } from 'node:http';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { isWithoutUser } from '../database/errors.js';
import { LimitReachedException } from './limit-reached.exception.js';
import type { ProblemDto } from './problem.dto.js';
import { ValidationFailedException } from './validation.js';

/** Turns every error into application/problem+json. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const problem = toProblem(exception);
    if (problem.status >= 500) this.logger.error(exception);
    if (response.headersSent) {
      // The answer has started, so its end must look broken and not complete.
      response.destroy();
      return;
    }
    // HTTP asks for it on every 401.
    if (problem.status === 401) response.set('WWW-Authenticate', 'Bearer');
    if (exception instanceof LimitReachedException) {
      response.set('Retry-After', String(exception.retryAfter));
    }
    response
      .status(problem.status)
      .type('application/problem+json')
      .send(JSON.stringify(problem));
  }
}

function toProblem(exception: unknown): ProblemDto {
  if (exception instanceof HttpException) {
    const problem = describe(exception.getStatus(), exception.message);
    if (exception.errorCode) problem.code = exception.errorCode;
    if (exception instanceof ValidationFailedException) {
      problem.errors = exception.errors;
    }
    return problem;
  }
  // Like the next call with this token.
  if (isWithoutUser(exception)) {
    return describe(401, 'This account does not exist any more.');
  }
  if (isClientError(exception)) {
    return describe(exception.statusCode, exception.message);
  }
  return describe(500, 'Something went wrong on the server.');
}

function describe(status: number, detail: string): ProblemDto {
  const title = STATUS_CODES[status] ?? 'Error';
  const code = title.toLowerCase().replaceAll(/[^a-z]+/g, '_');
  return { status, title, detail, code };
}

/** An error of Express itself, for example a body that is not JSON. */
function isClientError(
  error: unknown,
): error is Error & { statusCode: number } {
  return (
    error instanceof Error &&
    'expose' in error &&
    error.expose === true &&
    'statusCode' in error &&
    typeof error.statusCode === 'number'
  );
}
