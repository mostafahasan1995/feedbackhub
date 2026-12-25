import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import {
  categories,
  requests,
  statuses,
  users,
} from '../src/seed/demo-data.js';
import { seed } from '../src/seed/seed.js';
import { resetTaxonomy } from './support/board.js';

const connectionString = process.env.DATABASE_URL;
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const counts = async () => ({
  users: await prisma.user.count(),
  requests: await prisma.request.count(),
  votes: await prisma.vote.count(),
  comments: await prisma.comment.count(),
});

describe('seed', () => {
  const clear = async () => {
    await prisma.request.deleteMany();
    await prisma.user.deleteMany();
  };
  beforeAll(clear);
  afterAll(async () => {
    await clear();
    await prisma.$disconnect();
  });

  it('writes the demo data once, also when it runs twice', async () => {
    await seed(prisma);
    const first = await counts();
    expect(first).toMatchObject({ users: 3, requests: 22 });
    expect(first.votes).toBeGreaterThan(0);
    expect(first.comments).toBeGreaterThan(0);

    await seed(prisma);
    expect(await counts()).toEqual(first);
  });

  it('uses every status and every category', async () => {
    expect(
      await prisma.status.count({ where: { requests: { none: {} } } }),
    ).toBe(0);
    expect(
      await prisma.category.count({ where: { requests: { none: {} } } }),
    ).toBe(0);
  });

  it('does not bring back a user who has deleted the account', async () => {
    const { id } = users.bob;
    const votes = await prisma.vote.count({ where: { userId: id } });
    expect(votes).toBeGreaterThan(0);
    const before = await counts();
    try {
      await prisma.user.delete({ where: { id } });
      await prisma.deletedUser.create({ data: { id } });
      const deleted = { ...before, users: 2, votes: before.votes - votes };
      await seed(prisma);
      expect(await counts()).toEqual(deleted);
      // Also on an empty board: what bob wrote is there, as after a deletion.
      await prisma.request.deleteMany();
      await seed(prisma);
      expect(await counts()).toEqual(deleted);
      const authorId = null;
      expect(await prisma.request.count({ where: { authorId } })).toBe(
        requests.filter(({ author }) => author === 'bob').length,
      );
    } finally {
      await prisma.deletedUser.deleteMany();
      await clear();
      await seed(prisma);
    }
  });

  it('runs again after an admin has deleted a category and a status', async () => {
    try {
      await prisma.request.deleteMany();
      await prisma.category.delete({ where: { id: categories.question } });
      await prisma.status.delete({ where: { id: statuses.declined } });
      await seed(prisma);
      const { requests } = await counts();
      expect(requests).toBeGreaterThan(0);
      expect(requests).toBeLessThan(22);
      // What the admin deleted does not come back.
      expect(await prisma.category.count()).toBe(3);
      expect(await prisma.status.count()).toBe(5);
      const all = await counts();
      await seed(prisma);
      expect(await counts()).toEqual(all);
    } finally {
      await clear();
      await resetTaxonomy(prisma as never);
    }
  });
});
