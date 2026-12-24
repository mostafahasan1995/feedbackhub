import type { PrismaClient } from '../generated/prisma/client.js';
import { categories, requests, statuses, users } from './demo-data.js';

const day = 24 * 60 * 60 * 1000;

/** Demo ids are fixed, so a second run finds its own rows and adds nothing. */
const demoId = (block: number, index: number) =>
  `${block}0000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`;

/** Adds the demo data. It never changes or deletes a row that is there. */
export async function seed(prisma: PrismaClient): Promise<void> {
  const now = Date.now();
  const before = (days: number) => new Date(now - days * day);

  const requestRows = requests.map((request, index) => ({
    id: demoId(3, index),
    title: request.title,
    description: request.description,
    categoryId: categories[request.category],
    statusId: statuses[request.status],
    authorId: users[request.author].id,
    pinned: request.pinned ?? false,
    createdAt: before(request.daysAgo),
    updatedAt: before(request.daysAgo),
  }));
  const voteRows = requests.flatMap(({ votes, daysAgo }, index) =>
    votes.map((person) => ({
      requestId: demoId(3, index),
      userId: users[person].id,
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
      authorId: users[author].id,
      body,
      createdAt: before(daysAgo),
      updatedAt: before(daysAgo),
    }));

  const skipDuplicates = true;
  await prisma.$transaction([
    prisma.user.createMany({ data: Object.values(users), skipDuplicates }),
    prisma.request.createMany({ data: requestRows, skipDuplicates }),
    prisma.vote.createMany({ data: voteRows, skipDuplicates }),
    prisma.comment.createMany({ data: commentRows, skipDuplicates }),
  ]);
}
