import type { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaService } from '../src/database/prisma.service.js';
import { createTestApp } from './support/app.js';
import { addRequest, emptyBoard, waitForBlocked } from './support/board.js';
import { clientOf } from './support/client.js';
import { admin, alice, bob } from './support/issuer.js';

describe('/api/requests/:id/vote', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let send: ReturnType<typeof clientOf>;
  let vote: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    send = clientOf(app);
  });
  beforeEach(async () => {
    await emptyBoard(prisma);
    // Votes on another request, which no answer may count.
    await addRequest(prisma, {
      title: 'Another request',
      votes: [alice.sub, bob.sub],
    });
    vote = `/api/requests/${await addRequest(prisma, { title: 'Vote for me' })}/vote`;
  });
  afterAll(async () => {
    await prisma.request.deleteMany();
    await prisma.user.deleteMany();
    await app.close();
  });

  it('counts a second PUT of the same user once', async () => {
    for (let i = 0; i < 2; i++) {
      const { status, body } = await send('put', vote, alice);
      expect([status, body]).toEqual([200, { voteCount: 1, hasVoted: true }]);
    }
    const { body } = await send('put', vote, bob);
    expect(body).toEqual({ voteCount: 2, hasVoted: true });
  });

  it('answers a second DELETE like the first', async () => {
    await send('put', vote, alice);
    for (let i = 0; i < 2; i++) {
      const { status, body } = await send('delete', vote, alice);
      expect([status, body]).toEqual([200, { voteCount: 0, hasVoted: false }]);
    }
  });

  it("takes back the user's own vote only", async () => {
    await send('put', vote, bob);
    const { body } = await send('delete', vote, admin);
    expect(body).toEqual({ voteCount: 1, hasVoted: false });
    expect(await prisma.vote.count()).toBe(3);
  });

  it('counts 20 parallel PUTs of one user once', async () => {
    const answers = await Promise.all(
      Array.from({ length: 20 }, () => send('put', vote, alice)),
    );
    expect(answers.map(({ status }) => status)).toEqual(Array(20).fill(200));
    for (const { body } of answers) {
      expect(body).toEqual({ voteCount: 1, hasVoted: true });
    }
  });

  it('is what the list and the request say', async () => {
    await send('put', vote, alice);
    const request = await send('get', vote.replace('/vote', ''), alice);
    expect(request.body).toMatchObject({ voteCount: 1, hasVoted: true });
  });

  it('answers 404 when the request is deleted at the same moment', async () => {
    const id = await addRequest(prisma, { title: 'Soon it is gone' });
    let answer: ReturnType<typeof send> | undefined;
    await prisma.$transaction(async (transaction) => {
      await transaction.request.delete({ where: { id } });
      answer = send('put', `/api/requests/${id}/vote`, bob);
      await waitForBlocked(transaction, 1);
    });
    const { status, body } = await answer!;
    expect([status, body.code]).toEqual([404, 'not_found']);
  });

  it.each(['put', 'delete'] as const)(
    '%s answers 404 for a request that does not exist',
    async (method) => {
      for (const id of ['99999999-0000-4000-8000-000000000001', 'x']) {
        const { status, body } = await send(
          method,
          `/api/requests/${id}/vote`,
          alice,
        );
        expect([status, body.code]).toEqual([404, 'not_found']);
      }
    },
  );
});
