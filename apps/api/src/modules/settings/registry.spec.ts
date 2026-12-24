import { registry, type SettingKey } from './registry.js';

const keys = Object.keys(registry) as SettingKey[];

describe('settings registry', () => {
  it.each(keys)('accepts its own default for %s', (key) => {
    expect(registry[key].isValid(registry[key].default)).toBe(true);
  });

  it.each<[SettingKey, unknown]>([
    ['registration.policy', 'closed'],
    ['registration.allowedDomains', 'example.com'],
    ['registration.allowedDomains', ['no domain']],
    ['registration.allowedDomains', ['@example.com']],
    ['comments.requireApproval', 'true'],
    ['submissions.maxPerDay', 0],
    ['submissions.maxPerDay', 51],
    ['submissions.maxPerDay', 1.5],
    ['submissions.maxPerDay', '10'],
    ['features.similarRequests', null],
    ['ui.theme', 'blue'],
    ['ui.language', 'de'],
    ['list.sort', 'title'],
    ['list.status', 'open'],
    ['list.category', 1],
    ['notifications.emailOnComment', undefined],
  ])('refuses %s = %j', (key, value) => {
    expect(registry[key].isValid(value)).toBe(false);
  });

  it('lets a user override only these keys', () => {
    expect(keys.filter((key) => registry[key].overridable)).toEqual([
      'ui.theme',
      'ui.language',
      'list.sort',
      'list.status',
      'list.category',
      'notifications.emailOnComment',
    ]);
  });
});
