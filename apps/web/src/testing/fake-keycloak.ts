import type Keycloak from 'keycloak-js';

/** Keycloak after a successful sign-in, as far as the app looks at it. */
export function fakeKeycloak(roles: string[] = ['user']) {
  return {
    authenticated: true as boolean,
    token: 'test-token',
    subject: '00000000-0000-4000-8000-000000000002',
    tokenParsed: { name: 'Alice Haddad' },
    hasRealmRole: (role: string) => roles.includes(role),
    init: vi.fn().mockResolvedValue(true),
    updateToken: vi.fn().mockResolvedValue(false),
    login: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn().mockResolvedValue(undefined),
  } satisfies Partial<Keycloak>;
}
