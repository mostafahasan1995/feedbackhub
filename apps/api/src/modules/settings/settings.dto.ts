import { ApiProperty } from '@nestjs/swagger';
import {
  languages,
  type SettingKey,
  type SettingValue,
  sorts,
  themes,
} from './registry.js';

type Values = { [K in SettingKey]: SettingValue<K> };

/** The settings that the web app needs, already resolved for this user. */
export class ClientSettingsDto implements Partial<Values> {
  @ApiProperty({ enum: themes })
  'ui.theme': Values['ui.theme'];

  @ApiProperty({ enum: languages })
  'ui.language': Values['ui.language'];

  @ApiProperty({ enum: sorts })
  'list.sort': Values['list.sort'];

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  'list.status': Values['list.status'];

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  'list.category': Values['list.category'];

  @ApiProperty()
  'notifications.emailOnComment': boolean;
}

export class FeaturesDto {
  @ApiProperty()
  similarRequests: boolean;
}
