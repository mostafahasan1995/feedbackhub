import { ApiProperty } from '@nestjs/swagger';
import { Text } from '../../common/text.js';
import { AuthorDto } from '../requests/index.js';

/** The body of a new comment and of an edit. */
export class WriteCommentDto {
  @Text({ min: 1, max: 600 })
  body: string;
}

export class CommentDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  body: string;

  @ApiProperty({
    type: AuthorDto,
    nullable: true,
    description: 'Null when the user was deleted',
  })
  author: AuthorDto | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: Date;

  @ApiProperty({ description: 'The author changed it later' })
  edited: boolean;
}
