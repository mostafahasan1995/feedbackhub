import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { prepareDatabase } from './support/prepare-database.js';

const testUrl = process.env.DATABASE_URL as string;

describe('test database', () => {
  // Port 1: if the refusal were missing, nothing could be emptied here.
  it.each([
    'postgresql://user:pw@127.0.0.1:1/feedbackhub',
    'postgresql://user:pw@127.0.0.1:1/feedbackhub_test_copy',
    'postgresql://user:pw@127.0.0.1:1/feedbackhub?application_name=x_test',
    // Prisma opens the first part of the path, here "feedbackhub".
    'postgresql://user:pw@127.0.0.1:1/feedbackhub/x_test',
    'postgresql://user:pw@127.0.0.1:1/',
    undefined,
  ])('refuses to empty %s', (url) => {
    expect(() => prepareDatabase(url)).toThrow(/must end in _test/);
  });

  it('removes what an interrupted run left behind', async () => {
    const connect = () =>
      new PrismaClient({
        adapter: new PrismaPg({ connectionString: testUrl }),
      });
    const before = connect();
    await before.category.create({ data: { name: 'Left over', sortOrder: 0 } });
    await before.$disconnect();

    prepareDatabase(testUrl);

    const after = connect();
    const names = (
      await after.category.findMany({ orderBy: { sortOrder: 'asc' } })
    ).map(({ name }) => name);
    await after.$disconnect();
    expect(names).toEqual(['Bug', 'Feature', 'Improvement', 'Question']);
  }, 60_000);
});
