import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../src/config/env.js';
import { IdentityAdmin } from '../src/modules/identity/index.js';

const id = '99999999-0000-4000-8000-000000000001';
const tokenPath = '/auth/realms/feedbackhub/protocol/openid-connect/token';
const userPath = `/auth/admin/realms/feedbackhub/users/${id}`;

/** A small Keycloak: the two calls that the deletion makes. */
describe('the client for Keycloak', () => {
  type Answer = (response: ServerResponse) => void;
  const calls: { call: string; auth?: string; body: string }[] = [];
  const answers: Record<string, Answer> = {};

  const reply =
    (status: number, body = ''): Answer =>
    (response) =>
      response
        .writeHead(status, { 'Content-Type': 'application/json' })
        .end(body);

  const server = createServer(
    (request: IncomingMessage, response: ServerResponse) => {
      void text(request).then((body) => {
        const call = `${request.method} ${request.url}`;
        calls.push({ call, auth: request.headers.authorization, body });
        (answers[call] ?? reply(500))(response);
      });
    },
  );
  let admin: IdentityAdmin;

  beforeAll(async () => {
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const { port } = server.address() as AddressInfo;
    const env: Partial<Env> = {
      KEYCLOAK_ADMIN_URL: `http://127.0.0.1:${port}/auth/admin/realms/feedbackhub`,
      KEYCLOAK_ADMIN_CLIENT_ID: 'the-client',
      KEYCLOAK_ADMIN_CLIENT_SECRET: 'a secret & more',
    };
    admin = new IdentityAdmin({
      get: (key: keyof Env) => env[key],
    } as unknown as ConfigService<Env, true>);
  });
  beforeEach(() => {
    calls.length = 0;
    answers[`POST ${tokenPath}`] = reply(200, '{"access_token":"abc"}');
    answers[`DELETE ${userPath}`] = reply(204);
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  it('signs in as the service account and deletes this user', async () => {
    await admin.deleteUser(id);
    expect(calls.map(({ call }) => call)).toEqual([
      `POST ${tokenPath}`,
      `DELETE ${userPath}`,
    ]);
    expect(Object.fromEntries(new URLSearchParams(calls[0].body))).toEqual({
      grant_type: 'client_credentials',
      client_id: 'the-client',
      client_secret: 'a secret & more',
    });
    expect(calls[1].auth).toBe('Bearer abc');
  });

  it('takes "there is no such user" as done', async () => {
    answers[`DELETE ${userPath}`] = reply(404, '{"error":"User not found"}');
    await expect(admin.deleteUser(id)).resolves.toBeUndefined();
  });

  it.each<[string, string, Answer, string?]>([
    [
      'the secret is wrong',
      `POST ${tokenPath}`,
      reply(401, '{}'),
      'sign-in: 401',
    ],
    ['the answer has no token', `POST ${tokenPath}`, reply(200, '{}')],
    ['the answer is not JSON', `POST ${tokenPath}`, reply(200, '<html>')],
    ['the role is missing', `DELETE ${userPath}`, reply(403), 'deletion: 403'],
    ['Keycloak has an error', `DELETE ${userPath}`, reply(500)],
    [
      'the connection breaks',
      `DELETE ${userPath}`,
      (response) => response.destroy(),
    ],
  ])(
    'fails when %s, and never names the secret',
    async (_name, call, answer, reason = '') => {
      answers[call] = answer;
      const error: unknown = await admin
        .deleteUser(id)
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(Error);
      // The log is all that the operator gets.
      expect((error as Error).message).toContain(reason);
      expect(`${(error as Error).stack}`).not.toContain('a secret');
    },
  );

  it('does not wait for ever', async () => {
    const signal = AbortSignal.timeout.bind(AbortSignal);
    const timeout = vi
      .spyOn(AbortSignal, 'timeout')
      .mockImplementation(() => signal(100));
    answers[`DELETE ${userPath}`] = () => undefined;
    await expect(admin.deleteUser(id)).rejects.toThrow();
    expect(timeout.mock.calls[0][0]).toBeLessThanOrEqual(5000);
  });
});
