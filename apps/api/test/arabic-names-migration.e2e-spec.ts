import { readdirSync, readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { categories, statuses } from '../src/seed/demo-data.js';
import { seed } from '../src/seed/seed.js';

const MIGRATION = '20261226120000_arabic_names';
const schema = 'before_arabic_names';

/** A client whose tables are in this schema. `public` stays in reach for the extension. */
function clientOf() {
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.set('options', `-c search_path=${schema},public`);
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: url.href }, { schema }),
  });
}

/** The words that the owner has read in T-30. */
const words = {
  categories: ['خطأ', 'ميزة', 'تحسين', 'سؤال'],
  statuses: [
    'جديد',
    'قيد المراجعة',
    'مخطط له',
    'قيد التنفيذ',
    'مكتمل',
    'مرفوض',
  ],
};

describe('the migration that adds the Arabic names', () => {
  const prisma = clientOf();
  const run = (migration: string) =>
    prisma.$executeRawUnsafe(
      readFileSync(`prisma/migrations/${migration}/migration.sql`, 'utf8'),
    );
  /** Every row of every table, as text. */
  async function everything() {
    const tables = await prisma.$queryRaw<{ name: string }[]>`
      SELECT table_name AS name FROM information_schema.tables
      WHERE table_schema = ${schema} ORDER BY table_name`;
    const rows: Record<string, Record<string, unknown>[]> = {};
    for (const { name } of tables)
      rows[name] = (
        await prisma.$queryRawUnsafe<{ row: Record<string, unknown> }[]>(
          `SELECT to_jsonb(t) AS row FROM "${name}" t ORDER BY to_jsonb(t)::text`,
        )
      ).map(({ row }) => row);
    return rows;
  }
  const arabic = async (table: 'categories' | 'statuses') =>
    prisma.$queryRawUnsafe<{ name: string; ar: string | null }[]>(
      `SELECT name, name_ar AS ar FROM ${table} ORDER BY sort_order`,
    );

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await prisma.$executeRawUnsafe(`CREATE SCHEMA ${schema}`);
    const older = readdirSync('prisma/migrations')
      .filter((name) => /^\d/.test(name) && name < MIGRATION)
      .toSorted();
    expect(older).toHaveLength(6);
    for (const name of older) await run(name);
    await seed(prisma);
  });
  afterAll(async () => {
    await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await prisma.$disconnect();
  });

  it('fills in the ten words', async () => {
    await run(MIGRATION);
    const names = {
      categories: ['Bug', 'Feature', 'Improvement', 'Question'],
      statuses: [
        'New',
        'Under review',
        'Planned',
        'In progress',
        'Done',
        'Declined',
      ],
    };
    for (const table of ['categories', 'statuses'] as const)
      expect(await arabic(table)).toEqual(
        names[table].map((name, index) => ({ name, ar: words[table][index] })),
      );
  });

  it('leaves the rows of an admin empty, and changes and loses nothing else', async () => {
    await prisma.$executeRaw`UPDATE statuses SET name = 'Roadmap' WHERE id = ${statuses.planned}::uuid`;
    // Two built-in rows that have swapped their names, and a new row with a built-in name.
    await prisma.$executeRaw`UPDATE categories SET name = 'x' WHERE id = ${categories.bug}::uuid`;
    await prisma.$executeRaw`UPDATE categories SET name = 'Bug' WHERE id = ${categories.feature}::uuid`;
    await prisma.$executeRaw`UPDATE categories SET name = 'Feature' WHERE id = ${categories.bug}::uuid`;
    await prisma.$executeRaw`INSERT INTO categories (name, sort_order, is_active) VALUES ('New', 5, false), ('bug', 6, true)`;
    const before = await everything();
    expect(before.requests).toHaveLength(22);
    expect(before.categories).toHaveLength(6);

    await run(MIGRATION);
    expect(await arabic('categories')).toEqual([
      { name: 'Feature', ar: null },
      { name: 'Bug', ar: null },
      { name: 'Improvement', ar: 'تحسين' },
      { name: 'Question', ar: 'سؤال' },
      { name: 'New', ar: null },
      { name: 'bug', ar: null },
    ]);
    expect((await arabic('statuses')).map(({ ar }) => ar)).toEqual(
      words.statuses.map((word) => (word === 'مخطط له' ? null : word)),
    );
    const after = await everything();
    for (const table of ['categories', 'statuses'])
      for (const row of after[table]) delete row.name_ar;
    const sorted = (rows: typeof before) =>
      Object.entries(rows).map(([table, all]) => [
        table,
        all.map((row) => JSON.stringify(row)).toSorted(),
      ]);
    expect(sorted(after)).toEqual(sorted(before));
  });
});
