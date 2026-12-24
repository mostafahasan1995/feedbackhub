import { ApiProperty } from '@nestjs/swagger';
import { AuthenticatedUser } from '../modules/identity/index.js';
import { ClientSettingsDto, FeaturesDto } from '../modules/settings/index.js';
import { CategoryDto, StatusDto } from '../modules/taxonomy/index.js';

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
