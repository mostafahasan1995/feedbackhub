import {
  type ArgumentMetadata,
  HttpStatus,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';

/** PostgreSQL writes ids in small letters, and the code compares them with what was sent. */
@Injectable()
class IdPipe extends ParseUUIDPipe {
  override transform(value: string, metadata: ArgumentMetadata) {
    return super.transform(value.toLowerCase(), metadata);
  }
}

/** The ":id" of a route. Text that cannot be an id belongs to nothing, so it is a 404 too. */
export const IdParam = () =>
  Param(
    'id',
    new IdPipe({
      errorHttpStatusCode: HttpStatus.NOT_FOUND,
      exceptionFactory: () =>
        new NotFoundException('There is nothing with this id.'),
    }),
  );
