import type { NestExpressApplication } from '@nestjs/platform-express';
import type { JWTPayload } from 'jose';
import { PrismaService } from '../src/database/prisma.service.js';
import { IdentityAdmin } from '../src/modules/identity/index.js';
import { createTestApp } from './support/app.js';
import {
  addRequest,
  categories,
  emptyBoard,
  waitForBlocked,
} from './support/board.js';
import { clientOf } from './support/client.js';
import { admin, alice, bob } from './support/issuer.js';

describe('DELETE /api/me', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let send: ReturnType<typeof clientOf>;
  /** Stands in for Keycloak. */
  const deleteUser = vi.fn<(id: string) => Promise<void>>();

  beforeAll(async () => {
    app = await createTestApp({
      override: (builder) =>
        builder.overrideProvider(IdentityAdmin).useValue({ deleteUser }),
    });
    prisma = app.get(PrismaService);
    send = clientOf(app);
  });
  beforeEach(async () => {
    await emptyBoard(prisma);
    deleteUser.mockReset().mockResolvedValue();
  });
  afterAll(async () => {
    await emptyBoard(prisma);
    await prisma.user.deleteMany();
    await app.close();
  });

  const leave = (person: JWTPayload = alice) =>
    send('delete', '/api/me', person);
  const isThere = async (person: JWTPayload = alice) =>
    (await prisma.user.count({ where: { id: person.sub } })) === 1;

  /** Alice has a request with a vote and a comment of hers and of bob, and a setting. */
  async function fillBoard() {
    const id = await addRequest(prisma, {
      title: 'Written by alice',
      votes: [alice.sub, bob.sub],
    });
    for (const person of [alice, bob]) {
      await send('post', `/api/requests/${id}/comments`, person, {
        body: `By ${person.name}`,
      });
      await send('patch', '/api/me/settings', person, { 'ui.theme': 'dark' });
    }
    return id;
  }

  // The two calls to Keycloak may take that long, and Prisma ends a transaction after 5 seconds.
  it('waits for a slow Keycloak', { timeout: 15_000 }, async () => {
    deleteUser.mockImplementation(
      () => new Promise((resolve) => setTimeout(resolve, 5500)),
    );
    expect((await leave()).status).toBe(204);
    expect(await isThere()).toBe(false);
  });

  it('removes me, my votes and my settings, and keeps what I wrote', async () => {
    const id = await fillBoard();
    const { status, body } = await leave();
    expect([status, body]).toEqual([204, {}]);
    expect(deleteUser.mock.calls).toEqual([[alice.sub]]);

    expect(await isThere()).toBe(false);
    const { body: request } = await send('get', `/api/requests/${id}`, bob);
    expect(request).toMatchObject({
      title: 'Written by alice',
      author: null,
      voteCount: 1,
      hasVoted: true,
      commentCount: 2,
    });
    const { body: comments } = await send(
      'get',
      `/api/requests/${id}/comments`,
      bob,
    );
    expect(comments.items).toMatchObject([
      { body: 'By Alice Haddad', author: null, edited: false },
      { body: 'By Bob Miller', author: { id: bob.sub } },
    ]);
    // Nobody else has lost anything.
    expect(await prisma.userSetting.findMany()).toMatchObject([
      { userId: bob.sub },
    ]);
    expect(await isThere(bob)).toBe(true);
  });

  it('deletes nothing when Keycloak fails, and works at the next try', async () => {
    const id = await fillBoard();
    await prisma.invitation.create({ data: { email: alice.email } });
    deleteUser.mockRejectedValueOnce(new Error('503 from 10.0.0.7'));
    const { status, body } = await leave();
    expect([status, body.code]).toEqual([502, 'identity_provider_failed']);
    expect(body.detail).not.toContain('10.0.0.7');

    expect(await isThere()).toBe(true);
    const { body: request } = await send('get', `/api/requests/${id}`, alice);
    expect(request).toMatchObject({
      author: { id: alice.sub },
      voteCount: 2,
      hasVoted: true,
    });
    expect(await prisma.userSetting.count()).toBe(2);
    expect(await prisma.invitation.count()).toBe(1);
    expect((await leave()).status).toBe(204);
    expect(await prisma.invitation.count()).toBe(0);
  });

  it('asks Keycloak only after the row is gone, inside of the transaction', async () => {
    let seen: boolean | undefined;
    deleteUser.mockImplementationOnce(async () => {
      // From outside, the user is still there: nothing is committed.
      seen = await isThere();
    });
    await leave();
    expect(seen).toBe(true);
    expect(await isThere()).toBe(false);
  });

  it('refuses an admin', async () => {
    const { status, body } = await leave(admin);
    expect([status, body.code]).toEqual([409, 'admin_account']);
    expect(deleteUser).not.toHaveBeenCalled();
    expect(await isThere(admin)).toBe(true);
  });

  it('does not let the old token bring the account back', async () => {
    await leave();
    for (const [method, path] of [
      ['get', '/api/bootstrap'],
      ['get', '/api/me'],
      ['delete', '/api/me'],
    ] as const) {
      const { status, body } = await send(method, path, alice);
      expect([status, body.code]).toEqual([401, 'unauthorized']);
    }
    expect(await isThere()).toBe(false);
    expect(deleteUser).toHaveBeenCalledTimes(1);
  });

  // Otherwise the page would say that the board does not take new people.
  it('says the same when nobody may register', async () => {
    await leave();
    await prisma.appSetting.create({
      data: { key: 'registration.policy', value: 'domain_restricted' },
    });
    expect((await send('get', '/api/bootstrap', alice)).status).toBe(401);
  });

  it('stops the old token also in another copy of the API', async () => {
    await leave();
    const second = await createTestApp();
    try {
      const { status } = await clientOf(second)('get', '/api/me', alice);
      expect(status).toBe(401);
    } finally {
      await second.close();
    }
  });

  it('lets the same person register again, as somebody new', async () => {
    await leave();
    const again = { ...alice, sub: '99999999-0000-4000-8000-000000000002' };
    const { status, body } = await send('get', '/api/me', again);
    expect([status, body.id]).toEqual([200, again.sub]);
  });

  it('takes two calls at the same moment', async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    deleteUser.mockImplementationOnce(() => held);
    const first = leave();
    await vi.waitFor(() => expect(deleteUser).toHaveBeenCalled());
    const second = leave();
    await prisma.$transaction((transaction) => waitForAny(transaction));
    release();
    expect((await first).status).toBe(204);
    expect((await second).status).toBe(204);
    expect(deleteUser).toHaveBeenCalledTimes(1);
  });

  /** Until some statement of this database waits for a lock. */
  const waitForAny = (
    transaction: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
  ) =>
    vi.waitFor(async () => {
      const [{ waiting }] = await transaction.$queryRaw<[{ waiting: number }]>`
        SELECT count(*)::int AS waiting FROM pg_locks WHERE NOT granted`;
      expect(waiting).toBeGreaterThan(0);
    }, 4000);

  describe('what I send while my account is being deleted', () => {
    it.each<
      [string, 'post' | 'put' | 'patch', (id: string) => string, object?]
    >([
      [
        'a request',
        'post',
        () => '/api/requests',
        {
          title: 'My last wish',
          description: 'Long enough for the check of the API.',
          categoryId: categories.bug,
        },
      ],
      [
        'a comment',
        'post',
        (id) => `/api/requests/${id}/comments`,
        { body: 'Bye' },
      ],
      ['a vote', 'put', (id) => `/api/requests/${id}/vote`],
      [
        'a setting',
        'patch',
        () => '/api/me/settings',
        { 'ui.theme': 'dark', 'list.sort': 'top' },
      ],
    ])(
      '%s is refused like a call without an account',
      async (_name, method, path, sent) => {
        const id = await addRequest(prisma, {
          title: 'Written by bob',
          author: bob.sub,
        });
        let answer: ReturnType<typeof send> | undefined;
        await prisma.$transaction(async (transaction) => {
          await transaction.user.delete({ where: { id: alice.sub } });
          await transaction.deletedUser.create({ data: { id: alice.sub } });
          answer = send(method, path(id), alice, sent);
          await waitForBlocked(transaction, 1);
        });
        const { status, body } = await answer!;
        expect([status, body.code]).toEqual([401, 'unauthorized']);
        expect(await prisma.request.count()).toBe(1);
        expect(await prisma.comment.count()).toBe(0);
      },
    );
  });

  it('does not block an admin who deletes a request with my comments', async () => {
    const id = await addRequest(prisma, {
      title: 'Written by bob',
      author: bob.sub,
    });
    for (const body of ['First', 'Second']) {
      await send('post', `/api/requests/${id}/comments`, alice, { body });
    }
    let answer: ReturnType<typeof send> | undefined;
    // What a delete does, stopped half way: it has the request and one of the comments.
    await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT 1 FROM requests WHERE id = ${id}::uuid FOR UPDATE`;
      await transaction.$queryRaw`SELECT 1 FROM comments WHERE body = 'Second' FOR UPDATE`;
      answer = leave();
      await waitForBlocked(transaction, 1);
      await transaction.request.delete({ where: { id } });
    });
    expect((await answer!).status).toBe(204);
    expect(await prisma.request.count()).toBe(0);
  });
});
