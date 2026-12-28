import type { PrismaService } from '../../src/database/prisma.service.js';
import { Prisma } from '../../src/generated/prisma/client.js';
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

/** Removes every request, user and setting, and writes our three people. */
export async function emptyBoard(prisma: PrismaService) {
  await prisma.appSetting.deleteMany();
  await prisma.request.deleteMany();
  await prisma.user.deleteMany();
  await prisma.deletedUser.deleteMany();
  await prisma.invitation.deleteMany();
  await prisma.user.createMany({
    data: [admin, alice, bob].map(({ sub, email, name }) => ({
      id: sub,
      email,
      displayName: name,
    })),
  });
}

/** The two lists as the migration writes them. Only for a board without requests. */
export async function resetTaxonomy(prisma: PrismaService) {
  const names = [
    ['Bug', 'خطأ'],
    ['Feature', 'ميزة'],
    ['Improvement', 'تحسين'],
    ['Question', 'سؤال'],
  ];
  const steps = [
    ['New', 'جديد', 'blue', 0],
    ['Under review', 'قيد المراجعة', 'amber', 25],
    ['Planned', 'مخطط له', 'violet', 50],
    ['In progress', 'قيد التنفيذ', 'pink', 75],
    ['Done', 'مكتمل', 'green', 100],
    ['Declined', 'مرفوض', 'grey', null],
  ] as const;
  await prisma.category.deleteMany();
  await prisma.status.deleteMany();
  await prisma.category.createMany({
    data: Object.values(categories).map((id, index) => ({
      id,
      name: names[index][0],
      nameAr: names[index][1],
      sortOrder: index + 1,
    })),
  });
  await prisma.status.createMany({
    data: Object.values(statuses).map((id, index) => ({
      id,
      name: steps[index][0],
      nameAr: steps[index][1],
      color: steps[index][2],
      progress: steps[index][3],
      sortOrder: index + 1,
      isDefault: index === 0,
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
    // Inside a transaction this view stays as it was at the first look, so a connection that
    // is opened later would never be in it.
    await transaction.$executeRaw`SELECT pg_stat_clear_snapshot()`;
    const [{ waiting }] = await transaction.$queryRaw<[{ waiting: number }]>`
      SELECT count(*)::int AS waiting
      FROM pg_stat_activity
      WHERE datname = current_database()
        AND pg_backend_pid() = ANY(pg_blocking_pids(pid))`;
    expect(waiting).toBe(count);
  }, 4000);
}

/**
 * How PostgreSQL would run this statement if it had to avoid reading a whole table. The tables of
 * the tests are tiny, so it would always do that.
 */
export const planOf = (prisma: PrismaService, statement: Prisma.Sql) =>
  prisma.$transaction(async (transaction) => {
    await transaction.$executeRaw`SET LOCAL enable_seqscan = off`;
    const plan = await transaction.$queryRaw<{ 'QUERY PLAN': string }[]>`
      EXPLAIN ${statement}`;
    return plan.map((row) => row['QUERY PLAN']).join('\n');
  });
