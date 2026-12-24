import { Prisma } from '../generated/prisma/client.js';

/**
 * A foreign key refused the write: the row is still used, or the row it points to is gone.
 * Asking first does not replace this: another call can come between the question and the write.
 */
export const isStillReferenced = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2003';
