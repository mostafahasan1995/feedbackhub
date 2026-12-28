import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  Max,
  Min,
  ValidateBy,
} from 'class-validator';
import { Text } from '../../common/text.js';
import { AuthorDto } from '../requests/index.js';
import { readPosition } from './position.js';

export class ListCommentsQuery {
  @ApiPropertyOptional({
    description: 'Where the page before this one ended: its `next`',
  })
  @IsOptional()
  @ValidateBy({
    name: 'position',
    validator: {
      validate: (value) => readPosition(value) !== undefined,
      defaultMessage: () => 'must be the "next" of another page',
    },
  })
  after?: string;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 50,
    default: 10,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 10;
}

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

export class CommentPageDto {
  @ApiProperty({ type: [CommentDto] })
  items: CommentDto[];

  @ApiProperty({
    type: 'integer',
    description: 'All comments that this user may see, on every page',
  })
  total: number;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The `after` of the next page. Null: there is no more',
  })
  next: string | null;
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
