import { applyDecorators } from '@nestjs/common';
import {
  ApiProperty,
  type ApiPropertyOptions,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import {
  IsOptional,
  isUUID,
  ValidateBy,
  type ValidationArguments,
} from 'class-validator';
import { InSmallLetters } from '../../common/id.js';
import {
  languages,
  policies,
  registry,
  type SettingKey,
  type SettingValues as Values,
  sorts,
  themes,
} from './registry.js';

const settingOf = (argument?: ValidationArguments) =>
  registry[argument?.property as SettingKey];

/** A setting as a field. The registry has its rule, under the name of the field. */
const Setting = (options?: ApiPropertyOptions) =>
  applyDecorators(
    ApiProperty(options),
    ValidateBy({
      name: 'setting',
      validator: {
        validate: (value, argument) => settingOf(argument).isValid(value),
        defaultMessage: (argument) => settingOf(argument).rule,
      },
    }),
  );

/** The settings that a user can set for themselves. */
export class PersonalSettingsDto implements Partial<Values> {
  @Setting({ enum: themes })
  'ui.theme': Values['ui.theme'];

  @Setting({ enum: languages })
  'ui.language': Values['ui.language'];

  @Setting({ enum: sorts })
  'list.sort': Values['list.sort'];

  @Setting({ type: String, format: 'uuid', nullable: true })
  @InSmallLetters()
  'list.status': Values['list.status'];

  @Setting({ type: String, format: 'uuid', nullable: true })
  @InSmallLetters()
  'list.category': Values['list.category'];

  @Setting()
  'notifications.emailOnComment': boolean;
}

export class FeaturesDto {
  @ApiProperty()
  similarRequests: boolean;
}

/** The settings that the web app needs, already resolved for this user. */
export class ClientSettingsDto extends PersonalSettingsDto {
  @Setting()
  'comments.requireApproval': boolean;
}

/** Every setting with the app's value: what an admin saved, or the default of the code. */
export class AppSettingsDto extends ClientSettingsDto implements Values {
  @Setting({ enum: policies })
  'registration.policy': Values['registration.policy'];

  @Setting({ type: [String], example: ['acme.example'] })
  'registration.allowedDomains': string[];

  @Setting({ type: 'integer', minimum: 1, maximum: 50 })
  'submissions.maxPerDay': number;

  @Setting()
  'features.similarRequests': boolean;
}

/** What is not sent stays as it is. Null is a value ("no filter") and not "not sent". */
export class UpdateAppSettingsDto extends PartialType(AppSettingsDto, {
  skipNullProperties: false,
}) {}

/** What a user has chosen. A key that is missing follows the app. */
export class OwnSettingsDto extends PartialType(PersonalSettingsDto) {}

/** Null is taken: it means "follow the app again". So "no filter" needs a word of its own. */
export const ANY = 'any';

const Filter = () =>
  applyDecorators(
    ApiPropertyOptional({
      type: String,
      nullable: true,
      description: `An id, "${ANY}" for no filter, or null to follow the app`,
    }),
    InSmallLetters(),
    IsOptional(),
    ValidateBy({
      name: 'filter',
      validator: {
        validate: (value) => value === ANY || isUUID(value),
        defaultMessage: () => `must be an id, "${ANY}" or null`,
      },
    }),
  );

/** What is not sent stays as it is. Null removes the own value. */
export class UpdateOwnSettingsDto extends PartialType(
  OmitType(PersonalSettingsDto, ['list.status', 'list.category']),
) {
  @Filter()
  'list.status'?: string | null;

  @Filter()
  'list.category'?: string | null;
}
