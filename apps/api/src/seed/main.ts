import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { seed } from './seed.js';

// "npm run seed", or "node dist/seed/main.js" in the image.
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is not set.');

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});
try {
  await seed(prisma);
  console.log(
    `Demo data is in place: ${await prisma.request.count()} requests.`,
  );
} finally {
  await prisma.$disconnect();
}
