import { ApiProperty } from '@nestjs/swagger';
import { StatusColor } from '../../generated/prisma/enums.js';

export class CategoryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Bug' })
  name: string;
}

export class StatusDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'New' })
  name: string;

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
