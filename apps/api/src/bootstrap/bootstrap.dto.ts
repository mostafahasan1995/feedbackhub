import { ApiProperty } from '@nestjs/swagger';
import { AuthenticatedUser } from '../modules/identity/index.js';
import { ClientSettingsDto, FeaturesDto } from '../modules/settings/index.js';

const colors = [
  'blue',
  'amber',
  'violet',
  'pink',
  'green',
  'teal',
  'grey',
] as const;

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

  @ApiProperty({ enum: colors })
  color: (typeof colors)[number];

  @ApiProperty({
    type: Number,
    nullable: true,
    minimum: 0,
    maximum: 100,
    description: 'null means "closed without work"',
  })
  progress: number | null;

  @ApiProperty()
  isDefault: boolean;
}

/** Everything that the web app needs at the start, in one answer. */
export class BootstrapDto {
  @ApiProperty()
  user: AuthenticatedUser;

  @ApiProperty()
  settings: ClientSettingsDto;

  @ApiProperty()
  features: FeaturesDto;

  @ApiProperty({ type: [CategoryDto] })
  categories: CategoryDto[];

  @ApiProperty({ type: [StatusDto] })
  statuses: StatusDto[];
}
