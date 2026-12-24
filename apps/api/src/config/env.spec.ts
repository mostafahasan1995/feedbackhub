import { validateEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgresql://user:pw@localhost:5432/db',
  OIDC_ISSUER: 'http://localhost:8090/auth/realms/feedbackhub',
  OIDC_JWKS_URI: 'http://keycloak:8080/certs',
  OIDC_AUDIENCE: 'feedbackhub-api',
};

describe('validateEnv', () => {
  it('fills the defaults', () => {
    expect(validateEnv(valid)).toMatchObject({
      ...valid,
      PORT: 3000,
      LOG_LEVEL: 'info',
    });
  });

  it('turns PORT into a number', () => {
    expect(validateEnv({ ...valid, PORT: '4000' }).PORT).toBe(4000);
  });

  it.each([
    ['DATABASE_URL', undefined],
    ['DATABASE_URL', ''],
    ['DATABASE_URL', 'mysql://localhost/db'],
    ['OIDC_ISSUER', undefined],
    ['OIDC_ISSUER', 'localhost:8090'],
    ['OIDC_JWKS_URI', undefined],
    ['OIDC_JWKS_URI', '/certs'],
    ['OIDC_AUDIENCE', ''],
    ['PORT', 'abc'],
    ['PORT', '70000'],
    ['LOG_LEVEL', 'loud'],
  ])('names %s when it is %j', (key, value) => {
    expect(() => validateEnv({ ...valid, [key]: value })).toThrow(key);
  });

  it('names every wrong key at once and never prints a value', () => {
    const run = () =>
      validateEnv({
        ...valid,
        DATABASE_URL: 'mysql://user:secret@host',
        PORT: 'abc',
      });
    expect(run).toThrow(/DATABASE_URL[^]*PORT/);
    expect(run).not.toThrow(/secret/);
  });
});
