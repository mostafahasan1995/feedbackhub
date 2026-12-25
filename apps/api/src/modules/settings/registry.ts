import { isUUID } from 'class-validator';

interface Rule<T> {
  isValid: (value: unknown) => value is T;
  /** The same in words, for the answer to a wrong value. */
  rule: string;
}

interface Setting<T> extends Rule<T> {
  default: T;
  /** A user may set an own value. */
  overridable: boolean;
  /** The web app gets it from /api/bootstrap. */
  clientVisible: boolean;
}

const oneOf = <const T extends string>(...options: T[]): Rule<T> => ({
  isValid: (value): value is T => options.includes(value as T),
  rule: `must be one of: ${options.join(', ')}`,
});

const yesOrNo: Rule<boolean> = {
  isValid: (value) => typeof value === 'boolean',
  rule: 'must be true or false',
};

const wholeNumber = (min: number, max: number): Rule<number> => ({
  isValid: (value): value is number =>
    Number.isInteger(value) &&
    (value as number) >= min &&
    (value as number) <= max,
  rule: `must be a whole number from ${min} to ${max}`,
});

const idOrNull: Rule<string | null> = {
  isValid: (value): value is string | null => value === null || isUUID(value),
  rule: 'must be an id, or null for no filter',
};

const domain = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;
const domains: Rule<string[]> = {
  isValid: (value): value is string[] =>
    Array.isArray(value) &&
    value.every((item) => typeof item === 'string' && domain.test(item)),
  rule: 'must be a list of domains, for example acme.example',
};

const appOnly = <T>(
  defaultValue: T,
  rule: Rule<T>,
  clientVisible = false,
): Setting<T> => ({
  default: defaultValue,
  ...rule,
  overridable: false,
  clientVisible,
});

const perUser = <T>(defaultValue: T, rule: Rule<T>): Setting<T> => ({
  default: defaultValue,
  ...rule,
  overridable: true,
  clientVisible: true,
});

export const policies = ['open', 'domain_restricted', 'invite_only'] as const;
export const themes = ['system', 'light', 'dark'] as const;
export const languages = ['en', 'ar'] as const;
export const sorts = ['new', 'top'] as const;

/** Every setting of the app, in one place. */
export const registry = {
  'registration.policy': appOnly<(typeof policies)[number]>(
    'open',
    oneOf(...policies),
  ),
  'registration.allowedDomains': appOnly<string[]>([], domains),
  'comments.requireApproval': appOnly<boolean>(false, yesOrNo, true),
  'submissions.maxPerDay': appOnly<number>(10, wholeNumber(1, 50)),
  'features.similarRequests': appOnly<boolean>(true, yesOrNo, true),

  'ui.theme': perUser<(typeof themes)[number]>('system', oneOf(...themes)),
  'ui.language': perUser<(typeof languages)[number]>('en', oneOf(...languages)),
  'list.sort': perUser<(typeof sorts)[number]>('new', oneOf(...sorts)),
  'list.status': perUser<string | null>(null, idOrNull),
  'list.category': perUser<string | null>(null, idOrNull),
  'notifications.emailOnComment': perUser<boolean>(true, yesOrNo),
};

export type SettingKey = keyof typeof registry;
export type SettingValue<K extends SettingKey> =
  (typeof registry)[K]['default'];
export type SettingValues = { [K in SettingKey]: SettingValue<K> };
export const settingKeys = Object.keys(registry) as SettingKey[];
