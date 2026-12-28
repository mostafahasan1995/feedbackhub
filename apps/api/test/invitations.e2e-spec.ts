import type { NestExpressApplication } from '@nestjs/platform-express';
import type { JWTPayload } from 'jose';
import { PrismaService } from '../src/database/prisma.service.js';
import { IdentityAdmin } from '../src/modules/identity/index.js';
import { createTestApp } from './support/app.js';
import { emptyBoard, waitForBlocked } from './support/board.js';
import { clientOf } from './support/client.js';
import { admin, alice, bob } from './support/issuer.js';

const person = (last: number, more: JWTPayload = {}): JWTPayload => ({
  ...alice,
  sub: `99999999-0000-4000-8000-00000000000${last}`,
  email: 'carol@example.com',
  name: 'Carol',
  ...more,
});

describe('invitations', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let send: ReturnType<typeof clientOf>;

  beforeAll(async () => {
    app = await createTestApp({
      override: (builder) =>
        builder
          .overrideProvider(IdentityAdmin)
          .useValue({ deleteUser: async () => undefined }),
    });
    prisma = app.get(PrismaService);
    send = clientOf(app);
  });
  beforeEach(async () => {
    await emptyBoard(prisma);
    await policy('invite_only');
  });
  afterAll(async () => {
    await emptyBoard(prisma);
    await prisma.user.deleteMany();
    await app.close();
  });

  const policy = async (value: string) => {
    const { status } = await send('patch', '/api/admin/settings', admin, {
      'registration.policy': value,
    });
    expect(status).toBe(200);
  };
  const invite = (email: unknown) =>
    send('post', '/api/admin/invitations', admin, { email });
  const list = async () =>
    (await send('get', '/api/admin/invitations', admin)).body;
  const comeIn = (who: JWTPayload) => send('get', '/api/me', who);
  const expectRefused = async (who: JWTPayload, reason = /invit/i) => {
    const { status, body } = await comeIn(who);
    expect([status, body.code]).toEqual([403, 'registration_refused']);
    expect(body.detail).toMatch(reason);
    expect(await prisma.user.count({ where: { id: who.sub } })).toBe(0);
  };

  describe('the first sign-in', () => {
    it('is refused without an invitation', async () => {
      await invite('somebody.else@example.com');
      await expectRefused(person(1));
      expect(await list()).toMatchObject([{ acceptedAt: null }]);
    });

    it('takes the invitation, whatever the case of the letters', async () => {
      await invite(' Carol@Example.com ');
      const { status, body } = await comeIn(
        person(1, { email: 'CAROL@example.COM' }),
      );
      expect([status, body.id]).toEqual([200, person(1).sub]);
      expect(await list()).toMatchObject([
        { email: 'carol@example.com', acceptedAt: expect.any(String) },
      ]);
      // And from now on without one.
      expect((await comeIn(person(1))).status).toBe(200);
    });

    it('needs a verified email', async () => {
      await invite('carol@example.com');
      await expectRefused(person(1, { email_verified: false }), /verif/i);
      await expectRefused(person(1, { email_verified: undefined }), /verif/i);
      expect(await list()).toMatchObject([{ acceptedAt: null }]);
    });

    it('cannot use an invitation that somebody has accepted', async () => {
      await invite('carol@example.com');
      expect((await comeIn(person(1))).status).toBe(200);
      const [accepted] = await list();
      await expectRefused(person(2));
      expect(await list()).toEqual([accepted]);
    });

    it('lets in only one of two accounts at the same moment', async () => {
      await invite('carol@example.com');
      const answers = await Promise.all(
        [1, 2, 3, 4].map((last) => comeIn(person(last))),
      );
      expect(
        answers.map(({ status }) => status).toSorted((a, b) => a - b),
      ).toEqual([200, 403, 403, 403]);
    });

    it('answers every one of the parallel first requests of one account', async () => {
      await invite('carol@example.com');
      const answers = await Promise.all(
        Array.from({ length: 6 }, () => comeIn(person(1))),
      );
      expect(answers.map(({ status }) => status)).toEqual(Array(6).fill(200));
      expect(await prisma.user.count()).toBe(4);
    });

    it('is refused when the invitation is removed at the same moment', async () => {
      await invite('carol@example.com');
      let answer: ReturnType<typeof comeIn> | undefined;
      await prisma.$transaction(async (transaction) => {
        await transaction.invitation.deleteMany();
        answer = comeIn(person(1));
        await waitForBlocked(transaction, 1);
      });
      expect((await answer!).status).toBe(403);
      expect(await prisma.user.count({ where: { id: person(1).sub } })).toBe(0);
    });

    it('lets an admin and everybody with an account in', async () => {
      for (const who of [alice, bob, admin]) {
        expect((await comeIn(who)).status).toBe(200);
      }
      await prisma.user.delete({ where: { id: admin.sub } });
      expect((await comeIn(admin)).status).toBe(200);
    });

    // The list would show somebody who is here already as "not yet".
    it('accepts an invitation also while anyone may register', async () => {
      await policy('open');
      await invite('carol@example.com');
      await comeIn(person(1, { email_verified: false }));
      expect(await list()).toMatchObject([{ acceptedAt: null }]);
      await comeIn(person(2));
      expect(await list()).toMatchObject([{ acceptedAt: expect.any(String) }]);
      expect((await comeIn(person(3, { email: 'x@example.com' }))).status).toBe(
        200,
      );
    });
  });

  it('goes with the account that accepted it', async () => {
    await invite('carol@example.com');
    await comeIn(person(1));
    expect((await send('delete', '/api/me', person(1))).status).toBe(204);
    expect(await list()).toEqual([]);
    await expectRefused(person(2));
    await invite('carol@example.com');
    expect((await comeIn(person(2))).status).toBe(200);
  });

  // An admin may invite somebody who has an account already.
  it.each(['carol@example.com', 'CAROL@Example.com'])(
    'goes with the account of its address when it is still open, for %s',
    async (email) => {
      await policy('open');
      await comeIn(person(1, { email }));
      for (const address of ['Carol@example.com', 'dave@example.com'])
        await invite(address);
      const gone = await send('delete', '/api/me', person(1, { email }));
      expect(gone.status).toBe(204);
      expect(await list()).toMatchObject([{ email: 'dave@example.com' }]);
    },
  );

  it.each([false, undefined])(
    'stays when the token says email_verified: %s',
    async (email_verified) => {
      await policy('open');
      const who = person(1, { email_verified });
      await comeIn(who);
      await invite('carol@example.com');
      expect((await send('delete', '/api/me', who)).status).toBe(204);
      expect(await list()).toMatchObject([{ email: 'carol@example.com' }]);
    },
  );

  it('stays when another account has accepted it', async () => {
    await invite('carol@example.com');
    await comeIn(person(1));
    await policy('open');
    await comeIn(person(2));
    expect((await send('delete', '/api/me', person(2))).status).toBe(204);
    expect(await list()).toMatchObject([{ acceptedAt: expect.any(String) }]);
  });

  it('adds one, and lists the newest first', async () => {
    const { status, body } = await invite('  Carol@Example.com ');
    expect(status).toBe(201);
    expect(body).toEqual({
      id: expect.any(String),
      email: 'carol@example.com',
      createdAt: expect.any(String),
      acceptedAt: null,
    });
    await prisma.invitation.updateMany({
      data: { createdAt: new Date('2026-01-01') },
    });
    await invite('dave@example.com');
    expect((await list()).map(({ email }: { email: string }) => email)).toEqual(
      ['dave@example.com', 'carol@example.com'],
    );
  });

  it('refuses a second one for the same address, also at the same moment', async () => {
    const answers = await Promise.all(
      ['carol@example.com', 'CAROL@example.com', 'Carol@Example.Com'].map(
        invite,
      ),
    );
    expect(
      answers.map(({ status }) => status).toSorted((a, b) => a - b),
    ).toEqual([201, 409, 409]);
    const refused = answers.find(({ status }) => status === 409)!;
    expect(refused.body.code).toBe('already_invited');
    expect(await list()).toHaveLength(1);
  });

  it.each([
    '',
    'carol',
    'carol@',
    'a b@example.com',
    'Carol <carol@example.com>',
    'carol@example.com, dave@example.com',
    `${'a'.repeat(250)}@example.com`,
    'carol\0@example.com',
    null,
    7,
    undefined,
  ])('refuses the address %j', async (email) => {
    const { status, body } = await invite(email);
    expect([status, body.code]).toEqual([400, 'validation_failed']);
    expect(body.errors[0].field).toBe('email');
    expect(await list()).toEqual([]);
  });

  it('removes one, also when it was accepted: the account stays', async () => {
    for (const email of ['carol@example.com', 'dave@example.com']) {
      await invite(email);
    }
    await comeIn(person(1));
    for (const { id } of await list()) {
      const path = `/api/admin/invitations/${id}`;
      expect((await send('delete', path, admin)).status).toBe(204);
      expect((await send('delete', path, admin)).status).toBe(404);
    }
    expect(await list()).toEqual([]);
    expect((await comeIn(person(1))).status).toBe(200);
    await expectRefused(person(2, { email: 'dave@example.com' }));
  });

  it('answers 404 for an id that is none', async () => {
    const { status } = await send('delete', '/api/admin/invitations/x', admin);
    expect(status).toBe(404);
  });
});
