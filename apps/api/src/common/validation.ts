import {
  BadRequestException,
  ValidationPipe,
  type ValidationError,
} from '@nestjs/common';
import type { FieldErrorDto } from './problem.dto.js';

export class ValidationFailedException extends BadRequestException {
  constructor(readonly errors: FieldErrorDto[]) {
    super('Some fields are not valid.', { errorCode: 'validation_failed' });
  }
}

function toFieldErrors(
  errors: ValidationError[],
  parent = '',
): FieldErrorDto[] {
  return errors.flatMap(({ property, constraints, children }) => {
    const field = parent + property;
    return [
      ...Object.values(constraints ?? {}).map((message) => ({
        field,
        message,
      })),
      ...toFieldErrors(children ?? [], `${field}.`),
    ];
  });
}

export function createValidationPipe() {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) =>
      new ValidationFailedException(toFieldErrors(errors)),
  });
}
