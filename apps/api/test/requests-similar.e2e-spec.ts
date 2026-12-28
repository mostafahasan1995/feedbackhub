import type { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaService } from '../src/database/prisma.service.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { createTestApp } from './support/app.js';
import { addRequest, emptyBoard, planOf, statuses } from './support/board.js';
import { clientOf } from './support/client.js';
import { admin, alice, bob } from './support/issuer.js';

describe('GET /api/requests/similar', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let send: ReturnType<typeof clientOf>;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    send = clientOf(app);
  });
  beforeEach(() => emptyBoard(prisma));
  afterAll(async () => {
    await emptyBoard(prisma);
    await prisma.user.deleteMany();
    await app.close();
  });

  const similar = (title: string) =>
    send(
      'get',
      `/api/requests/similar?title=${encodeURIComponent(title)}`,
      alice,
    );
  const titles = async (title: string) =>
    (await similar(title)).body.map((found: { title: string }) => found.title);
  const flag = (on: boolean) =>
    send('patch', '/api/admin/settings', admin, {
      'features.similarRequests': on,
    });

  it('finds the most similar titles, the best one first', async () => {
    const id = await addRequest(prisma, {
      title: 'Dark mode for the dashboard',
      author: bob.sub,
      status: statuses.planned,
      votes: [alice.sub, bob.sub],
    });
    await addRequest(prisma, { title: 'A darker mode in the evening' });
    await addRequest(prisma, { title: 'Export expense reports to PDF' });
    const { status, body } = await similar('dark mode for dashboards');
    expect(status).toBe(200);
    expect(body[0]).toEqual({
      id,
      title: 'Dark mode for the dashboard',
      voteCount: 2,
    });
    expect(body.map((found: { title: string }) => found.title)).not.toContain(
      'Export expense reports to PDF',
    );
  });

  it('finds something while the title is still short', async () => {
    await addRequest(prisma, { title: 'Export expense reports to PDF' });
    for (const start of ['Exp', 'export', 'pdf', 'Expense rep'])
      expect(await titles(start), start).toEqual([
        'Export expense reports to PDF',
      ]);
    expect(await titles('zebra')).toEqual([]);
  });

  it('can use the index', async () => {
    const query = vi.spyOn(prisma, '$queryRaw');
    try {
      await titles('dark mode');
      const [call] = query.mock.calls as unknown as Parameters<
        typeof Prisma.sql
      >[];
      expect(await planOf(prisma, Prisma.sql(...call))).toContain(
        'requests_similar_idx',
      );
    } finally {
      query.mockRestore();
    }
  });

  it('answers with five at most', async () => {
    for (let count = 1; count <= 7; count++)
      await addRequest(prisma, { title: `Dark mode number ${count}` });
    expect(await titles('Dark mode number 6')).toHaveLength(5);
    expect((await titles('Dark mode number 6'))[0]).toBe('Dark mode number 6');
  });

  it.each(["'; DROP TABLE votes; --", '%%%', '___', '😀😀😀', '{{title}}'])(
    'takes "%s" as text',
    async (title) => {
      await addRequest(prisma, { title: 'Dark mode for the dashboard' });
      expect((await similar(title)).body).toEqual([]);
    },
  );

  it.each(['', 'ab', '  ab  ', 'x'.repeat(91)])(
    'refuses the title "%s"',
    async (title) => {
      const { status, body } = await similar(title);
      expect([status, body.errors[0].field]).toEqual([400, 'title']);
    },
  );

  it('is gone while the flag is off, and back with the next request', async () => {
    await addRequest(prisma, { title: 'Dark mode for the dashboard' });
    await flag(false);
    const { status, body } = await similar('dark mode');
    expect([status, body.code]).toEqual([404, 'feature_disabled']);
    const { body: start } = await send('get', '/api/bootstrap', alice);
    expect(start.features.similarRequests).toBe(false);
    await flag(true);
    expect(await titles('dark mode')).toEqual(['Dark mode for the dashboard']);
  });
});
