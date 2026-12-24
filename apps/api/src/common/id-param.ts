import {
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';

/** The ":id" of a route. Text that cannot be an id belongs to nothing, so it is a 404 too. */
export const IdParam = () =>
  Param(
    'id',
    new ParseUUIDPipe({
      errorHttpStatusCode: HttpStatus.NOT_FOUND,
      exceptionFactory: () =>
        new NotFoundException('There is nothing with this id.'),
    }),
  );
