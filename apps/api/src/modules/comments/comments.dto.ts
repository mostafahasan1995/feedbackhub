import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional } from 'class-validator';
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

  @ApiProperty({
    enum: ['visible', 'pending'],
    description: 'Only its author and admins receive a pending one',
  })
  status: 'visible' | 'pending';

  @ApiProperty({ format: 'date-time' })
  createdAt: Date;

  @ApiProperty({ description: 'The author changed it later' })
  edited: boolean;
}

export class ListQueueQuery {
  @ApiPropertyOptional({ enum: ['pending'], default: 'pending' })
  @IsIn(['pending'])
  status = 'pending' as const;
}

export class ApproveCommentDto {
  @ApiPropertyOptional({
    format: 'date-time',
    description:
      'The time of the last change, as the queue sent it. A newer text is not approved.',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  updatedAt?: string;
}

export class QueuedRequestDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  title: string;
}

/** One row of the queue: the comment, and the request it belongs to. */
export class QueuedCommentDto extends CommentDto {
  @ApiProperty({ format: 'date-time' })
  updatedAt: Date;

  @ApiProperty()
  request: QueuedRequestDto;
}
