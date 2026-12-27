import { ApiProperty, type ApiPropertyOptions } from '@nestjs/swagger';
import { StatusColor } from '../../generated/prisma/enums.js';

const arabicName = (example: string): ApiPropertyOptions => ({
  type: String,
  nullable: true,
  example,
  description: 'For the Arabic page. null: it shows "name" there too.',
});

export class CategoryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Bug' })
  name: string;

  @ApiProperty(arabicName('خطأ'))
  nameAr: string | null;
}

export class StatusDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'New' })
  name: string;

  @ApiProperty(arabicName('جديد'))
  nameAr: string | null;

  @ApiProperty({ enum: Object.values(StatusColor) })
  color: StatusColor;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    minimum: 0,
    maximum: 100,
    description: 'null means "closed without work"',
  })
  progress: number | null;

  @ApiProperty()
  isDefault: boolean;
}
