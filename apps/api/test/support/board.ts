import type { PrismaService } from '../../src/database/prisma.service.js';
import type { Prisma } from '../../src/generated/prisma/client.js';
import { categories, statuses } from '../../src/seed/demo-data.js';
import { admin, alice, bob } from './issuer.js';

export { categories, statuses };

const description = 'Long enough to pass the length check of the database.';

interface Sample {
  title: string;
  description?: string;
  category?: string;
  status?: string;
  author?: string | null;
  pinned?: boolean;
  createdAt?: Date;
  /** The ids of the voters. */
  votes?: string[];
  comments?: ('visible' | 'pending')[];
}

/** Removes every request and user, and writes our three people. */
export async function emptyBoard(prisma: PrismaService) {
  await prisma.request.deleteMany();
  await prisma.user.deleteMany();
  await prisma.user.createMany({
    data: [admin, alice, bob].map(({ sub, email, name }) => ({
      id: sub,
      email,
      displayName: name,
    })),
  });
}

/** Writes one request past the API. By default alice's new bug report without votes. */
export async function addRequest(prisma: PrismaService, sample: Sample) {
  const author = sample.author === undefined ? alice.sub : sample.author;
  const { id } = await prisma.request.create({
    data: {
      title: sample.title,
      description: sample.description ?? description,
      categoryId: sample.category ?? categories.bug,
      statusId: sample.status ?? statuses.new,
      authorId: author,
      pinned: sample.pinned,
      createdAt: sample.createdAt,
      votes: { create: (sample.votes ?? []).map((userId) => ({ userId })) },
      comments: {
        create: (sample.comments ?? []).map((status) => ({
          authorId: author,
          body: 'A comment',
          status,
        })),
      },
    },
  });
  return id;
}

/** Waits until so many statements of this database wait for a lock of this transaction. */
export async function waitForBlocked(
  transaction: Prisma.TransactionClient,
  count: number,
) {
  await vi.waitFor(async () => {
    const [{ waiting }] = await transaction.$queryRaw<[{ waiting: number }]>`
      SELECT count(*)::int AS waiting
      FROM pg_stat_activity
      WHERE datname = current_database()
        AND pg_backend_pid() = ANY(pg_blocking_pids(pid))`;
    expect(waiting).toBe(count);
  }, 4000);
}
