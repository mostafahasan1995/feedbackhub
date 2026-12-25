import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsUUID } from 'class-validator';

const small = (value: unknown) =>
  typeof value === 'string' ? value.toLowerCase() : value;

/** PostgreSQL writes ids in small letters, and the code compares them with what was sent. */
export const InSmallLetters = () =>
  Transform(({ value }: { value: unknown }) =>
    Array.isArray(value) ? value.map(small) : small(value),
  );

/** An id, or with `each` a list of ids, in a body or a query. `IdParam` is the one in a path. */
export const IsId = (options?: { each: true }) =>
  applyDecorators(InSmallLetters(), IsUUID(undefined, options));
