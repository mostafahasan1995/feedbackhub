import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PickType,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { IsId } from '../../common/id.js';
import { Text } from '../../common/text.js';
import { CategoryDto, StatusDto } from '../taxonomy/index.js';

export const sorts = ['new', 'top'] as const;
export type Sort = (typeof sorts)[number];

/** "true" and "false" in an address. Anything else stays as it is and is refused. */
const IsFlag = () => (target: object, key: string) => {
  Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )(target, key);
  IsBoolean({ message: 'must be true or false' })(target, key);
};

export class ListRequestsQuery {
  @ApiPropertyOptional({ enum: sorts, default: 'new' })
  @IsIn(sorts)
  sort: Sort = 'new';

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsId()
  status?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsId()
  category?: string;

  /** Looks in title and description. */
  @Text({ min: 0, max: 100, optional: true })
  q?: string;

  /** Only the requests of the signed-in user. */
  @ApiPropertyOptional({ default: false })
  @IsFlag()
  mine: boolean = false;

  /** Only requests whose status has a progress below 100. */
  @ApiPropertyOptional({ default: false })
  @IsFlag()
  open: boolean = false;

  /** The limit keeps the number of skipped rows in the range of an integer. */
  @ApiPropertyOptional({ type: 'integer', minimum: 1, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  page: number = 1;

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
  pageSize: number = 10;
}

const title = { min: 8, max: 90 };
const description = { min: 20, max: 1200 };

export class SimilarRequestsQuery {
  @Text({ min: 3, max: title.max }, { example: 'export reports' })
  title: string;
}

export class CreateRequestDto {
  @Text(title, { example: 'Export expense reports to PDF' })
  title: string;

  @Text(description)
  description: string;

  @ApiProperty({ format: 'uuid' })
  @IsId()
  categoryId: string;
}

/** What is not sent stays as it is. */
export class UpdateRequestDto {
  @Text({ ...title, optional: true })
  title?: string;

  @Text({ ...description, optional: true })
  description?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_body, value) => value !== undefined)
  @IsId()
  categoryId?: string;
}

/** What only an admin may change. What is not sent stays as it is. */
export class TriageRequestDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_body, value) => value !== undefined)
  @IsId()
  statusId?: string;

  @ApiPropertyOptional({ description: 'First in every sort' })
  @ValidateIf((_body, value) => value !== undefined)
  @IsBoolean()
  pinned?: boolean;
}

export class AuthorDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Alice Haddad' })
  displayName: string;
}

export class RequestStatusDto extends OmitType(StatusDto, ['isDefault']) {}

export class RequestDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Export expense reports to PDF' })
  title: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  category: CategoryDto;

  @ApiProperty()
  status: RequestStatusDto;

  @ApiProperty({
    type: AuthorDto,
    nullable: true,
    description: 'null when the user was deleted',
  })
  author: AuthorDto | null;

  @ApiProperty()
  pinned: boolean;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty({ type: 'integer' })
  voteCount: number;

  @ApiProperty({ description: 'The signed-in user has voted' })
  hasVoted: boolean;

  @ApiProperty({ type: 'integer', description: 'Visible comments only' })
  commentCount: number;
}

export class VoteDto {
  @ApiProperty({ type: 'integer' })
  voteCount: number;

  @ApiProperty()
  hasVoted: boolean;
}

/** Enough for a link. */
export class SimilarRequestDto extends PickType(RequestDto, [
  'id',
  'title',
  'voteCount',
]) {}

export class RequestPageDto {
  @ApiProperty({ type: [RequestDto] })
  items: RequestDto[];

  @ApiProperty({ type: 'integer' })
  page: number;

  @ApiProperty({ type: 'integer' })
  pageSize: number;

  @ApiProperty({ type: 'integer', description: 'All requests that match' })
  total: number;
}
