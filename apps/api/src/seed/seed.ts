import type { PrismaClient } from '../generated/prisma/client.js';
import {
  categories,
  colleagues,
  requests,
  statuses,
  users,
  type Voter,
} from './demo-data.js';

const voters: Record<
  Voter,
  { id: string; email: string; displayName: string }
> = { ...users, ...colleagues };

const day = 24 * 60 * 60 * 1000;

/** Demo ids are fixed, so a second run finds its own rows and adds nothing. */
const demoId = (block: number, index: number) =>
  `${block}0000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`;

/**
 * Adds the demo data. It never changes or deletes a row that is there, and it does not bring back
 * a category or a status that an admin has deleted: the requests that need one are left out. Nor
 * does it bring back a user who has deleted the account: what they wrote has no author then.
 */
export async function seed(prisma: PrismaClient): Promise<void> {
  const now = Date.now();
  const before = (days: number) => new Date(now - days * day);
  const deleted = await prisma.deletedUser.findMany();
  const isHere = (id: string) => !deleted.some((user) => user.id === id);
  const authorOf = (person: keyof typeof users) =>
    isHere(users[person].id) ? users[person].id : null;

  const requestRows = requests.map((request, index) => ({
    id: demoId(3, index),
    title: request.title,
    description: request.description,
    categoryId: categories[request.category],
    statusId: statuses[request.status],
    authorId: authorOf(request.author),
    pinned: request.pinned ?? false,
    createdAt: before(request.daysAgo),
    updatedAt: before(request.daysAgo),
  }));
  const voteRows = requests.flatMap(({ votes, daysAgo }, index) =>
    votes.map((person) => ({
      requestId: demoId(3, index),
      userId: voters[person].id,
      createdAt: before(daysAgo),
    })),
  );
  const commentRows = requests
    .flatMap(({ comments }, index) =>
      comments.map((comment) => ({ ...comment, requestId: demoId(3, index) })),
    )
    .map(({ requestId, author, daysAgo, body }, index) => ({
      id: demoId(4, index),
      requestId,
      authorId: authorOf(author),
      body,
      createdAt: before(daysAgo),
      updatedAt: before(daysAgo),
    }));

  const ids = (rows: { id: string }[]) => new Set(rows.map(({ id }) => id));
  const select = { id: true };
  const categoryIds = ids(await prisma.category.findMany({ select }));
  const statusIds = ids(await prisma.status.findMany({ select }));
  const possible = requestRows.filter(
    ({ categoryId, statusId }) =>
      categoryIds.has(categoryId) && statusIds.has(statusId),
  );
  const requestIds = ids(possible);
  const isPossible = ({ requestId }: { requestId: string }) =>
    requestIds.has(requestId);

  const skipDuplicates = true;
  await prisma.$transaction([
    prisma.user.createMany({
      data: Object.values(voters).filter(({ id }) => isHere(id)),
      skipDuplicates,
    }),
    prisma.request.createMany({ data: possible, skipDuplicates }),
    prisma.vote.createMany({
      data: voteRows.filter((row) => isPossible(row) && isHere(row.userId)),
      skipDuplicates,
    }),
    prisma.comment.createMany({
      data: commentRows.filter(isPossible),
      skipDuplicates,
    }),
  ]);
}
