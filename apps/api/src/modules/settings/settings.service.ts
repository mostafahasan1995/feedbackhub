import { Injectable } from '@nestjs/common';
import { registry, type SettingKey, type SettingValue } from './registry.js';
import type { ClientSettingsDto, FeaturesDto } from './settings.dto.js';

const featurePrefix = 'features.';

/** Answers with the code defaults. T-17 adds the app settings and the user's own values. */
@Injectable()
export class SettingsService {
  async get<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
    return registry[key].default;
  }

  /** What the web app may see. The features.* keys come apart, without the prefix. */
  async forClient(): Promise<{
    settings: ClientSettingsDto;
    features: FeaturesDto;
  }> {
    const settings: Record<string, unknown> = {};
    const features: Record<string, unknown> = {};
    for (const key of Object.keys(registry) as SettingKey[]) {
      if (!registry[key].clientVisible) continue;
      const value = await this.get(key);
      if (key.startsWith(featurePrefix)) {
        features[key.slice(featurePrefix.length)] = value;
      } else {
        settings[key] = value;
      }
    }
    return {
      settings: settings as unknown as ClientSettingsDto,
      features: features as unknown as FeaturesDto,
    };
  }
}
