import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  ArrayUnique,
  Equals,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { IsId } from '../../common/id.js';
import { Text } from '../../common/text.js';
import { StatusColor } from '../../generated/prisma/enums.js';
import { CategoryDto, StatusDto } from './taxonomy.dto.js';

export class AdminCategoryDto extends CategoryDto {
  @ApiProperty({ description: 'false: retired, nobody can choose it' })
  isActive: boolean;

  @ApiProperty({ type: 'integer' })
  requestCount: number;
}

export class AdminStatusDto extends StatusDto {
  @ApiProperty({ description: 'false: retired, nobody can choose it' })
  isActive: boolean;

  @ApiProperty({ type: 'integer' })
  requestCount: number;
}

const length = { min: 1, max: 24 };

export class CreateCategoryDto {
  @Text(length, { example: 'Bug' })
  name: string;

  @Text(
    { ...length, optional: true, nullable: true },
    { example: 'خطأ', description: 'null or an empty text removes it' },
  )
  nameAr?: string | null;
}

export class CreateStatusDto extends CreateCategoryDto {
  @ApiProperty({ enum: Object.values(StatusColor) })
  @IsEnum(StatusColor)
  color: StatusColor;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    minimum: 0,
    maximum: 100,
    description: 'null means "closed without work"',
  })
  @ValidateIf((_body, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(100)
  progress: number | null;
}

/** What is not sent stays as it is. Null is not "not sent". */
export class UpdateCategoryDto extends PartialType(CreateCategoryDto, {
  skipNullProperties: false,
}) {
  @ApiPropertyOptional({ description: 'false retires it, true restores it' })
  @ValidateIf((_body, value) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateStatusDto extends PartialType(CreateStatusDto, {
  skipNullProperties: false,
}) {
  @ApiPropertyOptional({ description: 'false retires it, true restores it' })
  @ValidateIf((_body, value) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    enum: [true],
    type: Boolean,
    description:
      'New requests get this status. The one that had this loses it, so there is always one.',
  })
  @ValidateIf((_body, value) => value !== undefined)
  @Equals(true)
  isDefault?: true;
}

export class OrderDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    description: 'All ids, also the retired ones, in the new order',
  })
  @IsArray()
  @ArrayUnique()
  @IsId({ each: true })
  ids: string[];
}
