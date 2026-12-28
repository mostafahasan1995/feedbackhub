import { Controller, Get } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { type JWTPayload, SignJWT, UnsecuredJWT } from 'jose';
import request from 'supertest';
import { PrismaService } from '../src/database/prisma.service.js';
import {
  type AuthenticatedUser,
  CurrentUser,
  Roles,
} from '../src/common/auth/index.js';
import { createTestApp } from './support/app.js';
import {
  admin,
  alice,
  audience,
  claims,
  keyServer,
  publicJwk,
  sign,
  signWithEs256,
  tokenOf,
} from './support/issuer.js';

@Controller('sample')
class SampleController {
  @Get()
  whoAmI(@CurrentUser() user: AuthenticatedUser) {
    return user;
  }

  @Get('admin')
  @Roles('admin')
  onlyAdmin() {
    return {};
  }
}

describe('token check and first login', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  const get = (path: string, token?: string) => {
    const call = request(app.getHttpServer()).get(path);
    return token ? call.set('Authorization', `Bearer ${token}`) : call;
  };

  beforeAll(async () => {
    app = await createTestApp({ controllers: [SampleController] });
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await prisma.user.deleteMany();
  });
  afterEach(() => {
    keyServer.up = true;
    vi.restoreAllMocks();
  });
  afterAll(() => app.close());

  describe('401', () => {
    const past = Math.floor(Date.now() / 1000) - 60;
    const cases: Record<string, () => string | Promise<string>> = {
      'an empty token': () => '',
      'text that is not a token': () => 'abc',
      'a signature by another key': () => sign(claims(), 'stranger'),
      'a changed payload': async () => {
        const [header, , signature] = (await sign(claims())).split('.');
        const payload = Buffer.from(JSON.stringify(claims(admin))).toString(
          'base64url',
        );
        return `${header}.${payload}.${signature}`;
      },
      'another issuer': () => sign(claims({ iss: 'http://evil.test' })),
      'another audience': () => sign(claims({ aud: 'account' })),
      'no audience': () => sign(claims({ aud: undefined })),
      'an expired token': () => sign(claims({ exp: past })),
      'a token without an end': () => sign(claims({ exp: undefined })),
      'alg none': () => new UnsecuredJWT(claims()).encode(),
      'ES256, although the realm has such a key': () => signWithEs256(claims()),
      'HS256 with the public key as the secret': () =>
        new SignJWT(claims())
          .setProtectedHeader({ alg: 'HS256', kid: 'test-key' })
          .sign(Buffer.from(JSON.stringify(publicJwk))),
      'no sub': () => sign(claims({ sub: undefined })),
      'a sub that is not a UUID': () => sign(claims({ sub: 'alice' })),
      'no email': () => sign(claims({ email: undefined })),
    };

    it('without a token', async () => {
      const response = await get('/api/sample')
        .expect(401)
        .expect('WWW-Authenticate', 'Bearer')
        .expect('Content-Type', /^application\/problem\+json/);
      expect(response.body).toEqual({
        status: 401,
        title: 'Unauthorized',
        detail: 'A valid access token is required.',
        code: 'unauthorized',
      });
    });

    it.each(Object.entries(cases))('for %s', async (_name, create) => {
      const token = await create();
      const response = await request(app.getHttpServer())
        .get('/api/sample')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
      expect(response.body.code).toBe('unauthorized');
      expect(await prisma.user.count()).toBe(0);
    });

    it('for a good token with another scheme', async () => {
      await request(app.getHttpServer())
        .get('/api/sample')
        .set('Authorization', `Basic ${await tokenOf(alice)}`)
        .expect(401);
    });
  });

  it('answers 503 and not 401 when the key server is down', async () => {
    // A new app, because the first one may already hold the keys.
    const fresh = await createTestApp({ controllers: [SampleController] });
    try {
      keyServer.up = false;
      const response = await request(fresh.getHttpServer())
        .get('/api/sample')
        .set('Authorization', `Bearer ${await tokenOf(alice)}`)
        .expect(503);
      expect(response.body.code).toBe('service_unavailable');
    } finally {
      await fresh.close();
    }
  });

  it('accepts a good token and creates the user once', async () => {
    const expected = {
      id: alice.sub,
      email: alice.email,
      displayName: alice.name,
      roles: ['user'],
    };
    await get('/api/sample', await tokenOf(alice)).expect(200, expected);
    await get('/api/sample', await tokenOf(alice)).expect(200, expected);
    expect(await prisma.user.count()).toBe(1);
  });

  it('accepts an audience list and ignores roles it does not know', async () => {
    const response = await get(
      '/api/sample',
      await sign(
        claims({
          aud: ['account', audience],
          realm_access: { roles: ['offline_access', 'user'] },
        }),
      ),
    ).expect(200);
    expect(response.body.roles).toEqual(['user']);
  });

  it('uses the email when the token has no name', async () => {
    const response = await get(
      '/api/sample',
      await sign(claims({ name: undefined })),
    ).expect(200);
    expect(response.body.displayName).toBe('alice');
  });

  // The rule of PATCH /api/me: 2 to 40 characters, one of them visible.
  it.each<[string, JWTPayload, string]>([
    ['a name of 501 characters', { name: 'x'.repeat(501) }, 'x'.repeat(40)],
    // Two units each in JavaScript.
    ['a name of 41 emojis', { name: '😀'.repeat(41) }, '😀'.repeat(40)],
    ['a name of 40', { name: 'x'.repeat(40) }, 'x'.repeat(40)],
    [
      'a space at the cut',
      { name: `  ${'x'.repeat(39)} and more` },
      'x'.repeat(39),
    ],
    ['only spaces', { name: '   ' }, 'alice'],
    ['only invisible signs', { name: '\u200B\u200D\u2800' }, 'alice'],
    [
      'only invisible signs before the cut',
      { name: `${'\u200B'.repeat(40)}Alice` },
      'alice',
    ],
    ['one letter', { name: 'x' }, 'alice'],
    ['a character that PostgreSQL cannot store', { name: 'Al\0ice' }, 'alice'],
    ['a name that is no text', { name: 7 }, 'alice'],
    [
      'no name and a long address',
      { name: ' ', email: `${'a'.repeat(64)}@feedbackhub.test` },
      'a'.repeat(40),
    ],
    [
      'no name and an address of one letter',
      { name: ' ', email: 'a@feedbackhub.test' },
      'User',
    ],
  ])('makes a display name from %s', async (_name, overrides, displayName) => {
    const token = await sign(claims(overrides));
    const response = await get('/api/sample', token).expect(200);
    expect(response.body.displayName).toBe(displayName);
  });

  it('keeps the stored name on later requests', async () => {
    await get('/api/sample', await tokenOf(alice)).expect(200);
    const response = await get(
      '/api/sample',
      await tokenOf({ ...alice, name: 'Other Name' }),
    ).expect(200);
    expect(response.body.displayName).toBe(alice.name);
  });

  it('creates one user for two parallel first requests', async () => {
    // Both requests look for the user before either of them creates it.
    const find = prisma.user.findUnique.bind(prisma.user);
    let release: () => void;
    const bothLooked = new Promise<void>((resolve) => {
      release = resolve;
    });
    let looked = 0;
    vi.spyOn(prisma.user, 'findUnique').mockImplementation((async (
      query: Parameters<typeof find>[0],
    ) => {
      const found = await find(query);
      expect(found).toBeNull();
      if (++looked === 2) release();
      await bothLooked;
      return found;
    }) as never);

    const token = await tokenOf(alice);
    const responses = await Promise.all([
      get('/api/sample', token),
      get('/api/sample', token),
    ]);
    expect(responses.map(({ status }) => status)).toEqual([200, 200]);
    expect(looked).toBe(2);
    expect(await prisma.user.count()).toBe(1);
  });

  it('lets only an admin use an admin route', async () => {
    const response = await get('/api/sample/admin', await tokenOf(alice))
      .expect(403)
      .expect('Content-Type', /^application\/problem\+json/);
    expect(response.body.code).toBe('forbidden');
    await get('/api/sample/admin', await tokenOf(admin)).expect(200);
    // No role list at all is a user without rights, not an error.
    await get(
      '/api/sample/admin',
      await tokenOf({ ...alice, realm_access: undefined }),
    ).expect(403);
  });

  describe('registration.policy = domain_restricted', () => {
    const allowDomains = (...domains: string[]) =>
      prisma.appSetting.createMany({
        data: [
          { key: 'registration.policy', value: 'domain_restricted' },
          { key: 'registration.allowedDomains', value: domains },
        ],
      });
    afterEach(() => prisma.appSetting.deleteMany());

    it.each([
      ['another domain', ['example.com'], {}, /domain/],
      ['a longer domain', ['hub.test'], {}, /domain/],
      ['no allowed domain', [], {}, /domain/],
      [
        'an email that is not verified',
        ['feedbackhub.test'],
        { email_verified: false },
        /verif/i,
      ],
      [
        'no email_verified claim',
        ['feedbackhub.test'],
        { email_verified: undefined },
        /verif/i,
      ],
    ])('refuses %s', async (_name, domains, overrides, reason) => {
      await allowDomains(...domains);
      const response = await get(
        '/api/sample',
        await tokenOf({ ...alice, ...overrides }),
      ).expect(403);
      expect(response.body.code).toBe('registration_refused');
      expect(response.body.detail).toMatch(reason);
      expect(await prisma.user.count()).toBe(0);
    });

    it('accepts an allowed domain in any case', async () => {
      await allowDomains('feedbackhub.test');
      const email = 'Alice@FeedbackHub.Test';
      await get('/api/sample', await tokenOf({ ...alice, email })).expect(200);
    });

    it('always accepts an admin', async () => {
      await allowDomains('example.com');
      await get(
        '/api/sample',
        await tokenOf({ ...admin, email_verified: false }),
      ).expect(200);
    });

    it('keeps a user who registered before the policy', async () => {
      await get('/api/sample', await tokenOf(alice)).expect(200);
      await allowDomains('example.com');
      await get('/api/sample', await tokenOf(alice)).expect(200);
    });
  });
});
