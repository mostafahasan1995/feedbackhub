import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { exportJWK, generateKeyPair, type JWTPayload, SignJWT } from 'jose';

const kid = 'test-key';
export const issuerUrl = 'http://issuer.test/auth/realms/feedbackhub';
export const audience = 'feedbackhub-api';

const keys = await generateKeyPair('RS256', { extractable: true });
/** A real key of the realm, but for an algorithm that we do not accept. */
const otherAlgKeys = await generateKeyPair('ES256', { extractable: true });
const otherAlgJwk = await exportJWK(otherAlgKeys.publicKey);
const strangerKeys = await generateKeyPair('RS256');
export const publicJwk = await exportJWK(keys.publicKey);

/** Set to false to see what the API does when Keycloak is down. */
export const keyServer = { up: true };

const server = createServer((_request, response) => {
  response.writeHead(keyServer.up ? 200 : 502, {
    'Content-Type': 'application/json',
  });
  response.end(
    JSON.stringify({
      keys: [
        { ...publicJwk, kid, alg: 'RS256', use: 'sig' },
        { ...otherAlgJwk, kid: 'es256-key', alg: 'ES256', use: 'sig' },
      ],
    }),
  );
});
await new Promise<void>((resolve) => {
  server.listen(0, '127.0.0.1', resolve);
});
server.unref();
const { port } = server.address() as AddressInfo;

process.env.OIDC_ISSUER = issuerUrl;
process.env.OIDC_AUDIENCE = audience;
process.env.OIDC_JWKS_URI = `http://127.0.0.1:${port}/certs`;
// Port 9 answers nobody: a test that deletes an account puts a fake in the place of Keycloak.
process.env.PUBLIC_URL = 'http://board.test';
process.env.SMTP_HOST = '127.0.0.1';
process.env.SMTP_PORT = '9';
process.env.MAIL_FROM = 'FeedbackHub <no-reply@board.test>';
process.env.KEYCLOAK_ADMIN_URL =
  'http://127.0.0.1:9/auth/admin/realms/feedbackhub';
process.env.KEYCLOAK_ADMIN_CLIENT_ID = 'feedbackhub-api';
process.env.KEYCLOAK_ADMIN_CLIENT_SECRET = 'test-secret';

export const admin = {
  sub: '00000000-0000-4000-8000-000000000001',
  email: 'admin@feedbackhub.test',
  email_verified: true,
  name: 'Ada Admin',
  realm_access: { roles: ['admin', 'user'] },
};
export const alice = {
  sub: '00000000-0000-4000-8000-000000000002',
  email: 'alice@feedbackhub.test',
  email_verified: true,
  name: 'Alice Haddad',
  realm_access: { roles: ['user'] },
};

export const bob = {
  sub: '00000000-0000-4000-8000-000000000003',
  email: 'bob@feedbackhub.test',
  email_verified: true,
  name: 'Bob Miller',
  realm_access: { roles: ['user'] },
};

/** The claims of a good token, with the shape that our realm sends. */
export function claims(overrides: JWTPayload = {}): JWTPayload {
  const now = Math.floor(Date.now() / 1000);
  return {
    iss: issuerUrl,
    aud: audience,
    iat: now,
    exp: now + 300,
    ...alice,
    ...overrides,
  };
}

/** Signs exactly these claims. A claim that is undefined is left out. */
export function sign(payload: JWTPayload, by: 'realm' | 'stranger' = 'realm') {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'RS256', kid, typ: 'JWT' })
    .sign(by === 'realm' ? keys.privateKey : strangerKeys.privateKey);
}

/** A valid signature of the realm with ES256. */
export function signWithEs256(payload: JWTPayload) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'ES256', kid: 'es256-key', typ: 'JWT' })
    .sign(otherAlgKeys.privateKey);
}

/** A good token of this person. */
export const tokenOf = (person: JWTPayload) => sign(claims(person));
