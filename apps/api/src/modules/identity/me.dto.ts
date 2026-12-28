import { ApiProperty } from '@nestjs/swagger';
import { Text } from '../../common/text.js';
import { OwnSettingsDto, PersonalSettingsDto } from '../settings/index.js';

/** The signed-in user, with what they chose and what counts where they chose nothing. */
export class MeDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'alice@feedbackhub.test' })
  email: string;

  @ApiProperty({ example: 'Alice Haddad' })
  displayName: string;

  @ApiProperty({ description: "The app's values" })
  defaults: PersonalSettingsDto;

  @ApiProperty({ description: 'Only what the user has chosen' })
  own: OwnSettingsDto;
}

/** The length of a display name. */
export const nameLength = { min: 2, max: 40 };

export class UpdateMeDto {
  @Text({ ...nameLength, optional: true }, { example: 'Alice Haddad' })
  displayName?: string;
}
