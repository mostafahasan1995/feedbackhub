import type { NestExpressApplication } from '@nestjs/platform-express';
import type { JWTPayload } from 'jose';
import { PrismaService } from '../src/database/prisma.service.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { createTestApp } from './support/app.js';
import {
  addRequest,
  categories,
  emptyBoard,
  planOf,
  statuses,
} from './support/board.js';
import { clientOf } from './support/client.js';
import { admin, alice, bob } from './support/issuer.js';

const day = (n: number) => new Date(Date.UTC(2026, 0, n));

describe('GET /api/requests', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let send: ReturnType<typeof clientOf>;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    send = clientOf(app);
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    await prisma.request.deleteMany();
    await prisma.user.deleteMany();
    await app.close();
  });

  async function list(query = '', person: JWTPayload = alice) {
    const response = await send('get', `/api/requests${query}`, person);
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    return response.body as {
      items: { id: string; title: string }[];
      page: number;
      pageSize: number;
      total: number;
    };
  }
  const titles = async (query = '', person: JWTPayload = alice) =>
    (await list(query, person)).items.map(({ title }) => title);

  describe('with five different requests', () => {
    beforeAll(async () => {
      await emptyBoard(prisma);
      await addRequest(prisma, {
        title: 'Oldest and most voted',
        description: 'The quarterly REPORT takes far too long to open.',
        status: statuses.planned,
        createdAt: day(1),
        votes: [alice.sub, bob.sub, admin.sub],
        comments: ['visible', 'visible', 'pending'],
      });
      await addRequest(prisma, {
        title: 'Pinned without votes',
        category: categories.question,
        status: statuses.done,
        author: bob.sub,
        createdAt: day(2),
        pinned: true,
      });
      await addRequest(prisma, {
        title: 'Export 100% of a report_page',
        category: categories.feature,
        status: statuses.declined,
        createdAt: day(3),
        votes: [bob.sub],
      });
      await addRequest(prisma, {
        title: 'Second most voted',
        category: categories.feature,
        author: bob.sub,
        createdAt: day(4),
        votes: [alice.sub, bob.sub],
      });
      await addRequest(prisma, {
        title: 'Newest of a deleted user',
        author: null,
        createdAt: day(5),
      });
    });

    it('sends everything that a row shows', async () => {
      const body = await list('?q=oldest');
      expect(body).toEqual({
        items: [
          {
            id: expect.any(String),
            title: 'Oldest and most voted',
            description: 'The quarterly REPORT takes far too long to open.',
            category: { id: categories.bug, name: 'Bug', nameAr: 'خطأ' },
            status: {
              id: statuses.planned,
              name: 'Planned',
              nameAr: 'مخطط له',
              color: 'violet',
              progress: 50,
            },
            author: { id: alice.sub, displayName: alice.name },
            pinned: false,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: expect.stringMatching(/^\d{4}-.*Z$/),
            voteCount: 3,
            hasVoted: true,
            commentCount: 2,
          },
        ],
        page: 1,
        pageSize: 10,
        total: 1,
      });
    });

    it('has no author when the user is deleted', async () => {
      expect((await list('?q=newest')).items[0]).toMatchObject({
        author: null,
        voteCount: 0,
        hasVoted: false,
        commentCount: 0,
      });
    });

    it('says for each user whether they have voted', async () => {
      const voted = async (person: JWTPayload) =>
        (await list('?q=second', person)).items[0];
      expect(await voted(bob)).toMatchObject({ voteCount: 2, hasVoted: true });
      expect(await voted(admin)).toMatchObject({
        voteCount: 2,
        hasVoted: false,
      });
    });

    it.each(['', '?sort=new'])(
      'puts pinned, then newest first: "%s"',
      async (query) => {
        expect(await titles(query)).toEqual([
          'Pinned without votes',
          'Newest of a deleted user',
          'Second most voted',
          'Export 100% of a report_page',
          'Oldest and most voted',
        ]);
      },
    );

    it('puts pinned, then most voted first', async () => {
      expect(await titles('?sort=top')).toEqual([
        'Pinned without votes',
        'Oldest and most voted',
        'Second most voted',
        'Export 100% of a report_page',
        'Newest of a deleted user',
      ]);
    });

    it.each([
      [
        `status=${statuses.new}`,
        ['Newest of a deleted user', 'Second most voted'],
      ],
      [
        `category=${categories.feature}`,
        ['Second most voted', 'Export 100% of a report_page'],
      ],
      [
        `category=${categories.feature}&status=${statuses.new}`,
        ['Second most voted'],
      ],
      ['mine=true', ['Export 100% of a report_page', 'Oldest and most voted']],
      [`mine=true&category=${categories.bug}`, ['Oldest and most voted']],
      ['mine=true&q=second', []],
      [
        'open=true',
        [
          'Newest of a deleted user',
          'Second most voted',
          'Oldest and most voted',
        ],
      ],
      // Upper and lower case do not matter, in the title and in the description.
      ['q=RePort', ['Export 100% of a report_page', 'Oldest and most voted']],
      ['q=%20second%20', ['Second most voted']],
      // These signs mean "anything" in SQL.
      ['q=100%25', ['Export 100% of a report_page']],
      ['q=t_p', ['Export 100% of a report_page']],
      ['q=%25%25', []],
      ['q=%5C', []],
      ["q='%3B%20DROP%20TABLE%20requests%3B--", []],
    ])('finds the right requests for %s', async (query, expected) => {
      const { items, total } = await list(`?${query}`);
      expect(items.map(({ title }) => title)).toEqual(expected);
      expect(total).toBe(expected.length);
    });

    it.each(['mine=false', 'open=false', 'q=', 'q=%20'])(
      'filters nothing for %s',
      async (query) => {
        expect((await list(`?${query}`)).total).toBe(5);
      },
    );

    it('shows bob his own requests, not those of alice', async () => {
      expect(await titles('?mine=true', bob)).toEqual([
        'Pinned without votes',
        'Second most voted',
      ]);
    });

    it.each([
      ['pageSize=1000', 'pageSize'],
      ['pageSize=51', 'pageSize'],
      ['pageSize=0', 'pageSize'],
      ['pageSize=1.5', 'pageSize'],
      ['page=0', 'page'],
      ['page=abc', 'page'],
      ['page=', 'page'],
      ['page=1e300', 'page'],
      ['sort=votes', 'sort'],
      ['sort=title%3B--', 'sort'],
      ['sort=constructor', 'sort'],
      ['sort=new&sort=top', 'sort'],
      ['status=new', 'status'],
      ['category=1', 'category'],
      ['mine=yes', 'mine'],
      ['open=1', 'open'],
      ['q=a&q=b', 'q'],
      ['q=%00', 'q'],
      [`q=${'a'.repeat(101)}`, 'q'],
      ['author=bob', 'author'],
    ])('answers 400 for %s', async (query, field) => {
      const { status, body } = await send(
        'get',
        `/api/requests?${query}`,
        alice,
      );
      expect(status).toBe(400);
      expect(body.code).toBe('validation_failed');
      expect(body.errors[0].field).toBe(field);
    });
  });

  describe('with Arabic text', () => {
    const night = 'إضافة الوضع الليلي';
    const button = 'زر اضافه في القائمة';
    const calendar = 'A calendar for the team';
    beforeAll(async () => {
      await emptyBoard(prisma);
      await addRequest(prisma, { title: night, createdAt: day(3) });
      await addRequest(prisma, { title: button, createdAt: day(2) });
      await addRequest(prisma, {
        title: calendar,
        description: 'نحتاج إلى إِضَافَة تقويم، 100% بالعربية',
        createdAt: day(1),
      });
    });
    const find = (q: string) => titles(`?q=${encodeURIComponent(q)}`);

    // The last one is written with separate signs: alef, then the hamza below it.
    it.each(['اضافة', 'إضافة', 'إضافةً', 'اضافه', 'إضـــافة', 'ا\u0655ضافة'])(
      'finds every way to write the word, in title and description, for "%s"',
      async (q) => {
        expect(await find(q)).toEqual([night, button, calendar]);
      },
    );

    it('sends the text as it was written', async () => {
      const { items } = await list(`?q=${encodeURIComponent('اضافه تقويم')}`);
      expect(items).toMatchObject([
        { description: 'نحتاج إلى إِضَافَة تقويم، 100% بالعربية' },
      ]);
    });

    it.each([
      ['أإآٱ', 'اااا'],
      ['مستشفى', 'مستشفي'],
      ['مكتبة', 'مكتبه'],
      ['مسؤول', 'مسوول'],
      ['وظائف', 'وظايف'],
      ['هٰذا', 'هذا'],
      ['مُدَرِّسٌ', 'مدرس'],
      ['جميـــل', 'جميل'],
    ])('counts "%s" and "%s" as the same', async (one, other) => {
      for (const [stored, typed] of [
        [one, other],
        [other, one],
      ]) {
        const title = `12345678 ${stored}`;
        const id = await addRequest(prisma, { title });
        expect(await find(typed)).toEqual([title]);
        await prisma.request.delete({ where: { id } });
      }
    });

    it('leaves out every sign that is not a letter', async () => {
      // Tatweel, 064B to 065F and the small alef, each between two letters.
      const signs = [
        0x640,
        ...Array.from({ length: 21 }, (_, i) => 0x64b + i),
        0x670,
      ];
      const title = `ب${signs.map((sign) => `${String.fromCodePoint(sign)}ب`).join('')}`;
      const id = await addRequest(prisma, { title });
      expect(await find('ب'.repeat(signs.length + 1))).toEqual([title]);
      await prisma.request.delete({ where: { id } });
    });

    it.each(['كتاب', 'اضافة%', 'اضاف_', '%ً%', '\\ً'])(
      'finds nothing for "%s"',
      async (q) => {
        expect(await find(q)).toEqual([]);
      },
    );

    it('takes % as a plain sign beside Arabic letters', async () => {
      expect(await find('100% بالعربيه')).toEqual([calendar]);
    });

    // Nothing is left to look for, as with an empty q.
    it.each(['ً', 'َُِّْ', 'ـ'])('filters nothing for only "%s"', async (q) => {
      expect(await find(q)).toHaveLength(3);
    });

    it('uses the index, for the rows and for the total', async () => {
      // In a small table any other index is cheaper.
      await prisma.$executeRaw`
        INSERT INTO requests (title, description, category_id, status_id)
        SELECT 'Filler number ' || n, repeat(md5(n::text), 20),
          ${categories.bug}::uuid, ${statuses.new}::uuid
        FROM generate_series(1, 1000) n`;
      await prisma.$executeRaw`VACUUM ANALYZE requests`;
      const query = vi.spyOn(prisma, '$queryRaw');
      expect(await find('اضافه')).toHaveLength(3);
      const sent = query.mock.calls as unknown as Parameters<
        typeof Prisma.sql
      >[];
      expect(sent).toHaveLength(2);
      const statements = sent.map((call) => Prisma.sql(...call));
      for (const statement of statements)
        expect(await planOf(prisma, statement)).toContain(
          'requests_search_idx',
        );
    });
  });

  describe('with 23 requests of the same moment', () => {
    beforeAll(async () => {
      await emptyBoard(prisma);
      for (let i = 1; i <= 23; i++) {
        await addRequest(prisma, {
          title: `Request number ${i}`,
          createdAt: day(1),
        });
      }
    });

    it.each(['new', 'top'])(
      'shows each request once over all pages, sort %s',
      async (sort) => {
        const pages = await Promise.all(
          [1, 2, 3, 4].map((page) => list(`?sort=${sort}&page=${page}`)),
        );
        expect(pages.map(({ items }) => items.length)).toEqual([10, 10, 3, 0]);
        const ids = pages.flatMap(({ items }) => items.map(({ id }) => id));
        expect(new Set(ids).size).toBe(23);
        // The last rule of the order. Without it the pages above may still be right by luck.
        expect(ids).toEqual(ids.toSorted());
        expect(pages[3]).toEqual({
          items: [],
          page: 4,
          pageSize: 10,
          total: 23,
        });
      },
    );

    it('accepts 50 as the largest page', async () => {
      const body = await list('?pageSize=50');
      expect(body.pageSize).toBe(50);
      expect(body.items).toHaveLength(23);
    });

    it('reads the rows with one query, however many there are', async () => {
      const query = vi.spyOn(prisma, '$queryRaw');
      const find = vi.spyOn(prisma.request, 'findMany');
      await list('?pageSize=50');
      expect(query).toHaveBeenCalledTimes(2); // The rows and the total.
      expect(find).not.toHaveBeenCalled();
    });
  });
});
