import { readdirSync, readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { seed } from '../src/seed/seed.js';

const MIGRATION = '20261228120000_arabic_search';
const schema = 'before_arabic_search';

/** A client whose tables are in this schema. `public` stays in reach for the extension. */
function clientOf() {
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.set('options', `-c search_path=${schema},public`);
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: url.href }, { schema }),
  });
}

describe('the migration that changes the search', () => {
  const prisma = clientOf();
  const run = (migration: string) =>
    prisma.$executeRawUnsafe(
      readFileSync(`prisma/migrations/${migration}/migration.sql`, 'utf8'),
    );
  const requests = () =>
    prisma.$queryRaw<object[]>`
      SELECT to_jsonb(r) AS row FROM requests r ORDER BY id`;
  const drop = () =>
    prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);

  beforeAll(async () => {
    await drop();
    await prisma.$executeRawUnsafe(`CREATE SCHEMA ${schema}`);
    const older = readdirSync('prisma/migrations')
      .filter((name) => /^\d/.test(name) && name < MIGRATION)
      .toSorted();
    expect(older).toHaveLength(7);
    for (const name of older) await run(name);
    await seed(prisma);
  });
  afterAll(async () => {
    await drop();
    await prisma.$disconnect();
  });

  it('keeps every request as it was written, and finds it', async () => {
    const id = '30000000-0000-4000-8000-000000000001';
    const title = 'إضافةُ الوضع الليلي';
    await prisma.request.update({ where: { id }, data: { title } });
    const before = await requests();
    expect(before).toHaveLength(22);

    await run(MIGRATION);
    expect(await requests()).toEqual(before);
    expect(
      await prisma.$queryRaw`
        SELECT id, title FROM requests
        WHERE search_text(title) ILIKE search_text('%اضافه%')`,
    ).toEqual([{ id, title }]);
  });
});
