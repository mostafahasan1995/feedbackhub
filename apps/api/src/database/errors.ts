import { Prisma } from '../generated/prisma/client.js';

/**
 * A foreign key refused the write: the row is still used, or the row it points to is gone.
 * Asking first does not replace this: another call can come between the question and the write.
 */
export const isStillReferenced = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2003';

/**
 * The write belongs to a user whose account was deleted while the call was running. The name of
 * the foreign key says so. Prisma puts it into the same place for its own and for raw queries.
 */
export const isWithoutUser = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  /_(author_id|user_id|updated_by)_fkey"/.test(JSON.stringify(error.meta));

/** A unique index refused the write: there is such a row already. */
export const isTaken = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';
