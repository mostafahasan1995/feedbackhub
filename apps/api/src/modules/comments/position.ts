/**
 * A place in the list of comments: the time and the id of the last one before it. The list goes on
 * from there also when that comment is deleted. A page number would skip one, or show one twice.
 */
export interface Position {
  createdAt: Date;
  id: string;
}

// PostgreSQL knows no year 0.
const SHAPE =
  /^((?!0000)\d{4}-[\d-]{5}T[\d:]{8}\.\d{3}Z)_([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/;

export const writePosition = ({ createdAt, id }: Position): string =>
  `${createdAt.toISOString()}_${id}`;

/** `undefined` for everything that `writePosition` cannot have written. */
export function readPosition(text: unknown): Position | undefined {
  const [, time, id] = (typeof text === 'string' && SHAPE.exec(text)) || [];
  if (!time || !id) return undefined;
  const createdAt = new Date(time);
  // The 30th of February would become a day in March.
  const isReal = !isNaN(+createdAt) && createdAt.toISOString() === time;
  return isReal ? { createdAt, id } : undefined;
}
