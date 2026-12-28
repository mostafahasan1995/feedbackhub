import { readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import {
  categories,
  colleagues,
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
    expect(first).toMatchObject({ users: 11, requests: 22 });
    expect(first.votes).toBeGreaterThan(0);
    expect(first.comments).toBeGreaterThan(0);

    await seed(prisma);
    expect(await counts()).toEqual(first);
  });

  it('brings back a deleted request, vote and comment, and keeps a changed row', async () => {
    const before = await counts();
    const [first, second] = await prisma.request.findMany({
      where: { votes: { some: {} }, comments: { some: {} } },
      orderBy: { id: 'asc' },
      take: 2,
    });
    const title = 'Changed by somebody';
    await prisma.request.delete({ where: { id: first.id } });
    await prisma.request.update({ where: { id: second.id }, data: { title } });
    await prisma.vote.deleteMany({ where: { requestId: second.id } });
    await prisma.comment.deleteMany({ where: { requestId: second.id } });
    try {
      await seed(prisma);
      expect(await counts()).toEqual(before);
      expect(
        await prisma.request.findUnique({ where: { id: second.id } }),
      ).toMatchObject({ title });
    } finally {
      await clear();
      await seed(prisma);
    }
  });

  it('gives the most voted open requests different numbers of votes', async () => {
    const most = await prisma.request.findMany({
      where: { status: { progress: { lt: 100 } } },
      select: { title: true, _count: { select: { votes: true } } },
      orderBy: [{ votes: { _count: 'desc' } }, { id: 'asc' }],
      take: 5,
    });
    // The same five in the same order as with three voters: the browser journeys read this list.
    expect(most.map(({ title, _count }) => [_count.votes, title])).toEqual([
      [11, 'Dark mode for the whole workspace'],
      [9, 'Export expense reports to PDF'],
      [8, 'Search does not find archived projects'],
      [6, 'Single sign-on for the mobile app'],
      [5, 'Slack message when my request changes status'],
    ]);
  });

  it('adds colleagues who only vote and cannot sign in', async () => {
    const realm = JSON.parse(
      readFileSync('../../deploy/keycloak/realm-feedbackhub.json', 'utf8'),
    ) as { users: { id?: string; email?: string }[] };
    const canSignIn = realm.users.flatMap(({ id, email }) => [id, email]);
    const ids = Object.values(colleagues).map(({ id }) => id);
    expect(ids).toHaveLength(8);
    for (const { id, email } of Object.values(colleagues)) {
      expect(canSignIn).not.toContain(id);
      expect(canSignIn).not.toContain(email);
      expect(
        await prisma.vote.count({ where: { userId: id } }),
      ).toBeGreaterThan(0);
    }
    const written = { where: { authorId: { in: ids } } };
    expect(await prisma.request.count(written)).toBe(0);
    expect(await prisma.comment.count(written)).toBe(0);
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
      const deleted = {
        ...before,
        users: before.users - 1,
        votes: before.votes - votes,
      };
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
