import { Injectable } from '@nestjs/common';
import { ValidationFailedException } from '../../common/validation.js';
import { PrismaService } from '../../database/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { TaxonomyService } from '../taxonomy/index.js';
import {
  registry,
  type SettingKey,
  settingKeys,
  type SettingValue,
  type SettingValues,
} from './registry.js';
import {
  ANY,
  type ClientSettingsDto,
  type FeaturesDto,
  type OwnSettingsDto,
  type PersonalSettingsDto,
  type UpdateAppSettingsDto,
  type UpdateOwnSettingsDto,
} from './settings.dto.js';

const featurePrefix = 'features.';

const defaults = Object.fromEntries(
  settingKeys.map((key) => [key, registry[key].default]),
) as SettingValues;

interface Row {
  key: string;
  value: unknown;
}

/**
 * Code default, then the app's row, then the user's row: the last one counts.
 * Nothing is kept in memory. With two copies of the API, one of them would go on with old values.
 */
@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly taxonomy: TaxonomyService,
  ) {}

  /** The app's value, without the choice of a user. */
  async get<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
    const rows = await this.prisma.appSetting.findMany({ where: { key } });
    return { ...defaults, ...(await this.usable(rows)) }[key];
  }

  /** The value for one user: their own choice, or else the app's. */
  async forPerson<K extends SettingKey>(
    userId: string,
    key: K,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<SettingValue<K>> {
    const ofApp = await client.appSetting.findMany({ where: { key } });
    const own = await client.userSetting.findMany({ where: { userId, key } });
    return {
      ...defaults,
      ...(await this.usable(ofApp)),
      ...(registry[key].overridable && (await this.usable(own))),
    }[key];
  }

  /** The app's values of all settings. */
  async forAdmin(): Promise<SettingValues> {
    const rows = await this.prisma.appSetting.findMany();
    return { ...defaults, ...(await this.usable(rows)) };
  }

  /** What the web app may see. The features.* keys come apart, without the prefix. */
  async forClient(userId: string): Promise<{
    settings: ClientSettingsDto;
    features: FeaturesDto;
  }> {
    const [ofApp, ofUser] = await Promise.all([
      this.forAdmin(),
      this.ownValues(userId),
    ]);
    const values: SettingValues = { ...ofApp, ...ofUser };
    const settings: Record<string, unknown> = {};
    const features: Record<string, unknown> = {};
    for (const key of settingKeys) {
      if (!registry[key].clientVisible) continue;
      if (key.startsWith(featurePrefix)) {
        features[key.slice(featurePrefix.length)] = values[key];
      } else {
        settings[key] = values[key];
      }
    }
    return {
      settings: settings as unknown as ClientSettingsDto,
      features: features as unknown as FeaturesDto,
    };
  }

  /** For the page of the user: what counts without them, and what they have chosen. */
  async forUser(
    userId: string,
  ): Promise<{ defaults: PersonalSettingsDto; own: OwnSettingsDto }> {
    const [ofApp, own] = await Promise.all([
      this.forAdmin(),
      this.ownValues(userId),
    ]);
    const defaults = Object.fromEntries(
      settingKeys
        .filter((key) => registry[key].overridable)
        .map((key) => [key, ofApp[key]]),
    );
    return { defaults: defaults as unknown as PersonalSettingsDto, own };
  }

  /** Saves all of the changes or none. The keys and the types are checked already. */
  async update(
    changes: UpdateAppSettingsDto,
    updatedBy: string,
  ): Promise<SettingValues> {
    const rows = sorted(changes);
    await this.checkFilters(rows);
    await this.prisma.$transaction(
      rows.map(({ key, value: raw }) => {
        const value = raw ?? Prisma.JsonNull;
        return this.prisma.appSetting.upsert({
          where: { key },
          create: { key, value, updatedBy },
          update: { value, updatedBy },
        });
      }),
    );
    return this.forAdmin();
  }

  /** Null deletes the row. A copy of the default would not follow the next change of the app. */
  async updateOwn(
    changes: UpdateOwnSettingsDto,
    userId: string,
  ): Promise<void> {
    const rows = sorted(changes).map(({ key, value }) => ({
      key,
      remove: value === null,
      value: value === ANY ? null : value,
    }));
    await this.checkFilters(rows);
    await this.prisma.$transaction(
      rows.map(({ key, remove, value: raw }) => {
        if (remove) {
          return this.prisma.userSetting.deleteMany({ where: { userId, key } });
        }
        const value = raw ?? Prisma.JsonNull;
        return this.prisma.userSetting.upsert({
          where: { userId_key: { userId, key } },
          create: { userId, key, value },
          update: { value },
        });
      }),
    );
  }

  private async ownValues(userId: string): Promise<Partial<SettingValues>> {
    const rows = await this.prisma.userSetting.findMany({ where: { userId } });
    return this.usable(
      rows.filter(({ key }) => registry[key as SettingKey]?.overridable),
    );
  }

  /**
   * Leaves out what an older version of the app or a later change of the lists has made wrong,
   * so that the layer below counts.
   */
  private async usable(rows: Row[]): Promise<Partial<SettingValues>> {
    const good = await Promise.all(
      rows.map(
        async ({ key, value }) =>
          Object.hasOwn(registry, key) &&
          registry[key as SettingKey].isValid(value) &&
          (await this.isInUse(key, value)),
      ),
    );
    return Object.fromEntries(
      rows
        .filter((_row, index) => good[index])
        .map((row) => [row.key, row.value]),
    );
  }

  private async checkFilters(rows: Row[]): Promise<void> {
    for (const { key, value } of rows) {
      if (await this.isInUse(key, value)) continue;
      throw new ValidationFailedException([
        { field: key, message: 'must be one that is in use' },
      ]);
    }
  }

  /** A default filter names a status or a category, which can be retired or deleted. */
  private async isInUse(key: string, value: unknown): Promise<boolean> {
    if (typeof value !== 'string') return true;
    if (key === 'list.status') return this.taxonomy.isActiveStatus(value);
    if (key === 'list.category') return this.taxonomy.isActiveCategory(value);
    return true;
  }
}

/**
 * What is sent, always in the order of the registry: two calls that lock the same rows
 * never wait for each other in a circle.
 */
const sorted = (changes: Partial<Record<SettingKey, unknown>>) =>
  settingKeys.flatMap((key) =>
    changes[key] === undefined
      ? []
      : [{ key, value: changes[key] as Prisma.InputJsonValue | null }],
  );
