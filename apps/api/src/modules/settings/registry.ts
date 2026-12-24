import { isUUID } from 'class-validator';

interface Setting<T> {
  default: T;
  isValid: (value: unknown) => value is T;
  /** A user may set an own value. */
  overridable: boolean;
  /** The web app gets it from /api/bootstrap. */
  clientVisible: boolean;
}

const oneOf =
  <const T extends string>(...options: T[]) =>
  (value: unknown): value is T =>
    options.includes(value as T);

const isBoolean = (value: unknown): value is boolean =>
  typeof value === 'boolean';

const isLimit = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1;

const isIdOrNull = (value: unknown): value is string | null =>
  value === null || isUUID(value);

const domain = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;
const isDomainList = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.every((item) => typeof item === 'string' && domain.test(item));

const appOnly = <T>(
  defaultValue: T,
  isValid: Setting<T>['isValid'],
  clientVisible = false,
): Setting<T> => ({
  default: defaultValue,
  isValid,
  overridable: false,
  clientVisible,
});

const perUser = <T>(
  defaultValue: T,
  isValid: Setting<T>['isValid'],
): Setting<T> => ({
  default: defaultValue,
  isValid,
  overridable: true,
  clientVisible: true,
});

export const policies = ['open', 'domain_restricted'] as const;
export const themes = ['system', 'light', 'dark'] as const;
export const languages = ['en', 'ar'] as const;
export const sorts = ['new', 'top'] as const;

/** Every setting of the app, in one place. */
export const registry = {
  'registration.policy': appOnly<(typeof policies)[number]>(
    'open',
    oneOf(...policies),
  ),
  'registration.allowedDomains': appOnly<string[]>([], isDomainList),
  'comments.requireApproval': appOnly<boolean>(false, isBoolean),
  'submissions.maxPerDay': appOnly<number>(10, isLimit),
  'features.similarRequests': appOnly<boolean>(true, isBoolean, true),

  'ui.theme': perUser<(typeof themes)[number]>('system', oneOf(...themes)),
  'ui.language': perUser<(typeof languages)[number]>('en', oneOf(...languages)),
  'list.sort': perUser<(typeof sorts)[number]>('new', oneOf(...sorts)),
  'list.status': perUser<string | null>(null, isIdOrNull),
  'list.category': perUser<string | null>(null, isIdOrNull),
  'notifications.emailOnComment': perUser<boolean>(true, isBoolean),
};

export type SettingKey = keyof typeof registry;
export type SettingValue<K extends SettingKey> =
  (typeof registry)[K]['default'];
