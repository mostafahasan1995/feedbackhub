import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { runTool } from './support/run-tool.js';

const connectionString = process.env.DATABASE_URL;
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const alice = '00000000-0000-4000-8000-000000000002';
const bob = '00000000-0000-4000-8000-000000000003';

describe('database rules', () => {
  let requestId: string;

  /** Bob's request with a vote and a comment by Alice. */
  beforeEach(async () => {
    await prisma.request.deleteMany();
    await prisma.user.deleteMany();
    await prisma.user.createMany({
      data: [
        { id: alice, email: 'alice@feedbackhub.test', displayName: 'Alice' },
        { id: bob, email: 'bob@feedbackhub.test', displayName: 'Bob' },
      ],
    });
    const category = await prisma.category.findFirstOrThrow();
    const status = await prisma.status.findFirstOrThrow({
      where: { isDefault: true },
    });
    const request = await prisma.request.create({
      data: {
        title: 'Dark mode for everyone',
        description: 'The dashboard is hard on the eyes in the evening.',
        categoryId: category.id,
        statusId: status.id,
        authorId: bob,
        votes: { create: { userId: alice } },
        comments: { create: { authorId: alice, body: 'Yes, please.' } },
      },
    });
    requestId = request.id;
  });

  afterAll(async () => {
    await prisma.request.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$disconnect();
  });

  it('refuses a second vote by the same user', async () => {
    await expect(
      prisma.vote.create({ data: { requestId, userId: alice } }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await prisma.vote.create({ data: { requestId, userId: bob } });
    expect(await prisma.vote.count()).toBe(2);
  });

  it('refuses a second default status', async () => {
    const other = await prisma.status.findFirstOrThrow({
      where: { isDefault: false },
    });
    await expect(
      prisma.status.update({
        where: { id: other.id },
        data: { isDefault: true },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('keeps the requests and comments of a deleted user, without the author', async () => {
    await prisma.user.deleteMany({ where: { id: { in: [alice, bob] } } });
    expect(
      await prisma.request.findUniqueOrThrow({
        where: { id: requestId },
        include: { votes: true, comments: true },
      }),
    ).toMatchObject({
      authorId: null,
      votes: [],
      comments: [{ authorId: null, body: 'Yes, please.' }],
    });
  });

  it('deletes the votes and comments of a deleted request', async () => {
    await prisma.request.delete({ where: { id: requestId } });
    expect(await prisma.vote.count()).toBe(0);
    expect(await prisma.comment.count()).toBe(0);
    expect(await prisma.user.count()).toBe(2);
  });

  it('refuses to delete a category or a status that is in use', async () => {
    const { categoryId, statusId } = await prisma.request.findUniqueOrThrow({
      where: { id: requestId },
    });
    await expect(
      prisma.category.delete({ where: { id: categoryId } }),
    ).rejects.toThrow();
    await expect(
      prisma.status.delete({ where: { id: statusId } }),
    ).rejects.toThrow();
  });

  it.each([
    ['a title of 7 characters', { title: 'x'.repeat(7) }],
    ['a title of 91 characters', { title: 'x'.repeat(91) }],
    ['a description of 19 characters', { description: 'x'.repeat(19) }],
    ['a description of 1201 characters', { description: 'x'.repeat(1201) }],
  ])('refuses %s', async (_name, data) => {
    await expect(
      prisma.request.update({ where: { id: requestId }, data }),
    ).rejects.toThrow(/check/i);
  });

  it('accepts the shortest and the longest title and description', async () => {
    // Not Latin letters: the limits count characters and not bytes.
    for (const [title, description] of [
      [8, 20],
      [90, 1200],
    ]) {
      await prisma.request.update({
        where: { id: requestId },
        data: {
          title: 'ش'.repeat(title),
          description: 'ش'.repeat(description),
        },
      });
    }
  });

  it.each([-1, 101])('refuses a progress of %i', async (progress) => {
    const status = await prisma.status.findFirstOrThrow();
    await expect(
      prisma.status.update({ where: { id: status.id }, data: { progress } }),
    ).rejects.toThrow(/check/i);
  });

  it('accepts a progress of 0, 100 and none', async () => {
    const { id, progress } = await prisma.status.findFirstOrThrow();
    try {
      for (const value of [0, 100, null]) {
        await prisma.status.update({
          where: { id },
          data: { progress: value },
        });
      }
    } finally {
      await prisma.status.update({ where: { id }, data: { progress } });
    }
  });

  describe('names of 1 to 24 characters', () => {
    const create = {
      categories: (name: string) =>
        prisma.category.create({ data: { name, sortOrder: 9 } }),
      statuses: (name: string) =>
        prisma.status.create({ data: { name, sortOrder: 9, color: 'teal' } }),
    };
    const shortest = 'ش';
    const longest = 'ش'.repeat(24);

    afterEach(async () => {
      const where = { name: { in: [shortest, longest] } };
      await prisma.category.deleteMany({ where });
      await prisma.status.deleteMany({ where });
    });

    it.each(['categories', 'statuses'] as const)('for %s', async (table) => {
      await create[table](shortest);
      await create[table](longest);
      await expect(create[table]('')).rejects.toThrow(/check/i);
      await expect(create[table]('x'.repeat(25))).rejects.toThrow(/check/i);
    });
  });

  it('accepts comments of 1 to 600 characters only', async () => {
    const comment = (body: string) =>
      prisma.comment.create({ data: { requestId, authorId: bob, body } });
    await comment('ش');
    await comment('ش'.repeat(600));
    await expect(comment('')).rejects.toThrow(/check/i);
    await expect(comment('x'.repeat(601))).rejects.toThrow(/check/i);
  });

  it('can use the trigram index to search inside title and description', async () => {
    const plan = await prisma.$transaction(async (transaction) => {
      // The table is tiny, so PostgreSQL would read all of it.
      await transaction.$executeRaw`SET LOCAL enable_seqscan = off`;
      return transaction.$queryRaw<{ 'QUERY PLAN': string }[]>`
        EXPLAIN SELECT id FROM requests
        WHERE title ILIKE '%dark%' OR description ILIKE '%dark%'`;
    });
    expect(JSON.stringify(plan)).toContain('requests_search_idx');
  });

  // The same comparison as "prisma migrate dev", without a shadow database.
  it('leaves nothing for a next migration', () => {
    const { status, stdout, stderr } = runTool('prisma', [
      'migrate',
      'diff',
      '--from-config-datasource',
      '--to-schema',
      'prisma',
      '--exit-code',
      '--script',
    ]);
    expect({ status, stdout, stderr }).toMatchObject({ status: 0 });
  }, 30_000);
});
