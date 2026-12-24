import { spawnSync } from 'node:child_process';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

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

  it('counts characters and not bytes', async () => {
    await prisma.request.update({
      where: { id: requestId },
      data: { title: 'ش'.repeat(90) },
    });
  });

  it.each([-1, 101])('refuses a progress of %i', async (progress) => {
    const status = await prisma.status.findFirstOrThrow();
    await expect(
      prisma.status.update({ where: { id: status.id }, data: { progress } }),
    ).rejects.toThrow(/check/i);
  });

  it('refuses an empty name and a long name', async () => {
    for (const name of ['', 'x'.repeat(25)]) {
      await expect(
        prisma.category.create({ data: { name, sortOrder: 9 } }),
      ).rejects.toThrow(/check/i);
    }
  });

  it('refuses a comment that is empty or too long', async () => {
    for (const body of ['', 'x'.repeat(601)]) {
      await expect(
        prisma.comment.create({ data: { requestId, authorId: bob, body } }),
      ).rejects.toThrow(/check/i);
    }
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
    const { status, stdout, stderr } = spawnSync(
      'npx',
      [
        'prisma',
        'migrate',
        'diff',
        '--from-config-datasource',
        '--to-schema',
        'prisma',
        '--exit-code',
        '--script',
      ],
      { encoding: 'utf8' },
    );
    expect({ status, stdout, stderr }).toMatchObject({ status: 0 });
  }, 30_000);
});
