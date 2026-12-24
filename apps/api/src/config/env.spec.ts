import { validateEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgresql://user:pw@localhost:5432/db',
  OIDC_ISSUER: 'http://localhost:8090/auth/realms/feedbackhub',
  OIDC_JWKS_URI: 'http://keycloak:8080/certs',
  OIDC_AUDIENCE: 'feedbackhub-api',
  PUBLIC_URL: 'http://localhost:8090',
  SMTP_HOST: 'mailpit',
  SMTP_PORT: '1025',
  MAIL_FROM: 'FeedbackHub <no-reply@feedbackhub.test>',
  KEYCLOAK_ADMIN_URL: 'http://keycloak:8080/auth/admin/realms/feedbackhub',
  KEYCLOAK_ADMIN_CLIENT_ID: 'feedbackhub-api',
  KEYCLOAK_ADMIN_CLIENT_SECRET: 'secret-of-the-client',
};

describe('validateEnv', () => {
  it('fills the defaults', () => {
    expect(validateEnv(valid)).toMatchObject({
      ...valid,
      SMTP_PORT: 1025,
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
    ['PUBLIC_URL', 'localhost:8090'],
    ['PUBLIC_URL', 'http://localhost:8090/'],
    ['SMTP_HOST', ''],
    ['SMTP_PORT', undefined],
    ['SMTP_PORT', '0'],
    ['MAIL_FROM', 'nobody'],
    ['MAIL_FROM', undefined],
    ['KEYCLOAK_ADMIN_URL', undefined],
    ['KEYCLOAK_ADMIN_URL', 'http://keycloak:8080/auth'],
    ['KEYCLOAK_ADMIN_URL', 'http://keycloak:8080/auth/admin/realms/'],
    ['KEYCLOAK_ADMIN_URL', 'keycloak/auth/admin/realms/feedbackhub'],
    ['KEYCLOAK_ADMIN_CLIENT_ID', ''],
    ['KEYCLOAK_ADMIN_CLIENT_SECRET', undefined],
    ['KEYCLOAK_ADMIN_CLIENT_SECRET', ''],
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
