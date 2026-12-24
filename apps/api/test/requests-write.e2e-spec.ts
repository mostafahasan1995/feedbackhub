import type { NestExpressApplication } from '@nestjs/platform-express';
import type { JWTPayload } from 'jose';
import { PrismaService } from '../src/database/prisma.service.js';
import { SettingsService } from '../src/modules/settings/index.js';
import { createTestApp } from './support/app.js';
import {
  addRequest,
  categories,
  emptyBoard,
  statuses,
} from './support/board.js';
import { clientOf } from './support/client.js';
import { admin, alice, bob } from './support/issuer.js';

const hour = 60 * 60 * 1000;
const good = {
  title: 'Export to PDF',
  description: 'Finance asks for a PDF every month.',
  categoryId: categories.feature,
};
const nowhere = '99999999-0000-4000-8000-000000000001';

describe('requests: submit, open, edit, delete', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let send: ReturnType<typeof clientOf>;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    send = clientOf(app);
  });
  beforeEach(() => emptyBoard(prisma));
  afterEach(async () => {
    vi.restoreAllMocks();
    await prisma.category.deleteMany({ where: { name: 'Retired' } });
  });
  afterAll(async () => {
    await prisma.request.deleteMany();
    await prisma.user.deleteMany();
    await app.close();
  });

  const submit = (body: object = good, person: JWTPayload = alice) =>
    send('post', '/api/requests', person, body);

  /** A category that was retired after `requests` used it. */
  async function retiredCategory() {
    const { id } = await prisma.category.create({
      data: { name: 'Retired', sortOrder: 9, isActive: false },
    });
    return id;
  }

  describe('POST /api/requests', () => {
    it('takes the author from the token and the default status', async () => {
      const { status, body } = await submit({
        ...good,
        title: '  Export to PDF ',
      });
      expect(status).toBe(201);
      expect(body).toMatchObject({
        title: 'Export to PDF',
        description: good.description,
        category: { id: categories.feature, name: 'Feature' },
        status: { id: statuses.new },
        author: { id: alice.sub },
        pinned: false,
        voteCount: 0,
        hasVoted: false,
        commentCount: 0,
      });
      const opened = await send('get', `/api/requests/${body.id}`, bob);
      expect(opened.status).toBe(200);
      expect(opened.body).toEqual(body);
    });

    // A user must not set these, so a client that tries is wrong and hears about it.
    it.each([
      ['authorId', bob.sub],
      ['statusId', statuses.done],
      ['pinned', true],
      ['createdAt', '2020-01-01T00:00:00Z'],
      ['id', nowhere],
    ])('refuses the field %s', async (field, value) => {
      const { status, body } = await submit({ ...good, [field]: value });
      expect(status).toBe(400);
      expect(body.errors).toEqual([{ field, message: expect.any(String) }]);
      expect(await prisma.request.count()).toBe(0);
    });

    it.each([
      ['title', 'a'.repeat(7)],
      ['title', `${'a'.repeat(7)}      `],
      ['title', 'a'.repeat(91)],
      // Seven signs, although JavaScript counts fourteen.
      ['title', '😀'.repeat(7)],
      ['title', 'With a \0 inside'],
      ['title', 12345678],
      ['title', undefined],
      ['title', null],
      ['description', 'a'.repeat(19)],
      ['description', 'a'.repeat(1201)],
      ['description', ['a'.repeat(30)]],
      ['categoryId', 'feature'],
      ['categoryId', nowhere],
      ['categoryId', undefined],
    ])('refuses %s = %j', async (field, value) => {
      const { status, body } = await submit({ ...good, [field]: value });
      expect(status).toBe(400);
      expect(body.code).toBe('validation_failed');
      expect(
        body.errors.map((error: { field: string }) => error.field),
      ).toContain(field);
    });

    it.each([
      ['a'.repeat(8), 'a'.repeat(20)],
      ['a'.repeat(90), 'a'.repeat(1200)],
      ['😀'.repeat(90), '❤️'.repeat(600)],
    ])(
      'accepts the smallest and the largest text',
      async (title, description) => {
        const { status, body } = await submit({ ...good, title, description });
        expect(status).toBe(201);
        expect(body).toMatchObject({ title, description });
      },
    );

    it('refuses a retired category', async () => {
      const { status, body } = await submit({
        ...good,
        categoryId: await retiredCategory(),
      });
      expect(status).toBe(400);
      expect(body.errors[0].field).toBe('categoryId');
    });

    it('stores HTML as plain text', async () => {
      const title = '<img src=x onerror=alert(1)>';
      const { body } = await submit({ ...good, title });
      expect(body.title).toBe(title);
    });
  });

  describe('the daily limit', () => {
    /** Alice's request, `hours` old. */
    const older = (hours: number, author = alice.sub) =>
      addRequest(prisma, {
        title: `${hours} hours old`,
        createdAt: new Date(Date.now() - hours * hour),
        author,
      });

    it('refuses number 11 within 24 hours and says when to come back', async () => {
      await older(20);
      for (let i = 0; i < 8; i++) await older(1);
      await older(1, bob.sub);
      expect((await submit()).status).toBe(201);

      const refused = await submit();
      expect(refused.status).toBe(429);
      expect(refused.headers['content-type']).toMatch(
        /^application\/problem\+json/,
      );
      expect(refused.body.code).toBe('submission_limit_reached');
      // The oldest of the ten leaves the 24 hours in 4 hours.
      const seconds = Number(refused.headers['retry-after']);
      expect(seconds).toBeGreaterThan(4 * 3600 - 60);
      expect(seconds).toBeLessThanOrEqual(4 * 3600);
      expect((await submit(good, bob)).status).toBe(201);
    });

    it('forgets what is older than 24 hours', async () => {
      for (let i = 0; i < 9; i++) await older(1);
      await older(24.01);
      expect((await submit()).status).toBe(201);
      expect((await submit()).status).toBe(429);
    });

    it('takes the limit from the settings', async () => {
      const settings = app.get(SettingsService);
      const get = settings.get.bind(settings);
      vi.spyOn(settings, 'get').mockImplementation(async (key) =>
        key === 'submissions.maxPerDay' ? (2 as never) : get(key),
      );
      const statuses = [];
      for (let i = 0; i < 3; i++) statuses.push((await submit()).status);
      expect(statuses).toEqual([201, 201, 429]);
    });

    it('lets one of several parallel submits through at the limit', async () => {
      for (let i = 0; i < 9; i++) await older(1);
      let answers: ReturnType<typeof submit>[] = [];
      // Nobody can write a request until this transaction ends. So all five are on their way
      // at the same time, and the test does not depend on luck.
      await prisma.$transaction(async (transaction) => {
        await transaction.$executeRaw`LOCK TABLE requests IN EXCLUSIVE MODE`;
        answers = Array.from({ length: 5 }, () => submit());
        await vi.waitFor(async () => {
          const [{ waiting }] = await transaction.$queryRaw<
            [{ waiting: number }]
          >`
            SELECT count(*)::int AS waiting
            FROM pg_locks l JOIN pg_database d ON d.oid = l.database
            WHERE NOT l.granted AND d.datname = current_database()`;
          expect(waiting).toBe(5);
        }, 4000);
      });
      const statuses = (await Promise.all(answers)).map(({ status }) => status);
      expect(statuses.toSorted((a, b) => a - b)).toEqual([
        201, 429, 429, 429, 429,
      ]);
      expect(await prisma.request.count()).toBe(10);
    });
  });

  it.each(['get', 'patch', 'delete'] as const)(
    '%s answers 404 for a request that does not exist',
    async (method) => {
      for (const id of [nowhere, 'x', '1%00']) {
        const { status, body } = await send(
          method,
          `/api/requests/${id}`,
          admin,
          method === 'patch' ? {} : undefined,
        );
        expect([id, status, body.code]).toEqual([id, 404, 'not_found']);
      }
    },
  );

  describe('PATCH /api/requests/:id', () => {
    const edit = (id: string, body: object, person: JWTPayload = alice) =>
      send('patch', `/api/requests/${id}`, person, body);

    it('changes only what is sent', async () => {
      const id = await addRequest(prisma, {
        title: 'Before the edit',
        status: statuses.planned,
        pinned: true,
        votes: [bob.sub],
      });
      const first = await edit(id, { title: ' After the edit ' });
      expect(first.status).toBe(200);
      expect(first.body).toMatchObject({
        title: 'After the edit',
        category: { id: categories.bug },
        status: { id: statuses.planned },
        pinned: true,
        voteCount: 1,
      });
      const { body } = await edit(id, {
        description: good.description,
        categoryId: categories.question,
      });
      expect(body).toMatchObject({
        title: 'After the edit',
        description: good.description,
        category: { id: categories.question },
      });
      expect(Date.parse(body.updatedAt)).toBeGreaterThan(
        Date.parse(first.body.createdAt),
      );
    });

    it.each([
      ['another user', bob],
      ['an admin who is not the author', admin],
    ])('answers 403 to %s', async (_name, person) => {
      const id = await addRequest(prisma, { title: 'Of alice herself' });
      const { status, body } = await edit(
        id,
        { title: 'Changed by others' },
        person,
      );
      expect(status).toBe(403);
      expect(body.code).toBe('forbidden');
      expect(
        (await prisma.request.findUniqueOrThrow({ where: { id } })).title,
      ).toBe('Of alice herself');
    });

    it('answers 403 when the author was deleted', async () => {
      const id = await addRequest(prisma, {
        title: 'Of nobody now',
        author: null,
      });
      expect((await edit(id, { title: 'Changed by others' })).status).toBe(403);
    });

    it.each([
      ['authorId', bob.sub],
      ['statusId', statuses.done],
      ['pinned', true],
      ['title', 'short'],
      ['title', null],
      ['description', null],
      ['categoryId', null],
      ['categoryId', nowhere],
    ])('refuses %s = %j', async (field, value) => {
      const id = await addRequest(prisma, { title: 'Before the edit' });
      const { status, body } = await edit(id, { [field]: value });
      expect(status).toBe(400);
      expect(body.errors[0].field).toBe(field);
    });

    it('refuses a retired category, but keeps the one that the request has', async () => {
      const category = await retiredCategory();
      const id = await addRequest(prisma, { title: 'Before the edit' });
      expect((await edit(id, { categoryId: category })).status).toBe(400);

      const old = await addRequest(prisma, {
        title: 'With an old category',
        category,
      });
      const kept = await edit(old, {
        title: 'Still with it',
        categoryId: category,
      });
      expect(kept.status).toBe(200);
      expect(kept.body.category.name).toBe('Retired');
      await prisma.request.deleteMany();
    });
  });

  describe('DELETE /api/requests/:id', () => {
    it.each([
      ['the author', alice, 204, 0],
      ['an admin', admin, 204, 0],
      ['another user', bob, 403, 1],
    ])('by %s', async (_name, person, status, left) => {
      const id = await addRequest(prisma, {
        title: 'Of alice herself',
        votes: [bob.sub],
        comments: ['visible'],
      });
      const response = await send('delete', `/api/requests/${id}`, person);
      expect(response.status).toBe(status);
      expect(await prisma.request.count()).toBe(left);
      expect(await prisma.vote.count()).toBe(left);
    });
  });
});
