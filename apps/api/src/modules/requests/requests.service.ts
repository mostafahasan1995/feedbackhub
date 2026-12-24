import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import type {
  ListRequestsQuery,
  RequestDto,
  RequestPageDto,
  Sort,
} from './requests.dto.js';

/** The only two pieces of SQL that a sort can become. */
const orders: Record<Sort, Prisma.Sql> = {
  new: Prisma.sql`r.created_at DESC`,
  top: Prisma.sql`"voteCount" DESC`,
};

@Injectable()
export class RequestsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    query: ListRequestsQuery,
    userId: string,
  ): Promise<RequestPageDto> {
    const { page, pageSize } = query;
    const matches = matching(query, userId);
    const [items, [{ total }]] = await Promise.all([
      this.read(
        userId,
        Prisma.sql`
          WHERE ${matches}
          ORDER BY r.pinned DESC, ${orders[query.sort]}, r.id
          LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
      ),
      this.prisma.$queryRaw<[{ total: number }]>`
        SELECT count(*)::int AS total
        FROM requests r JOIN statuses s ON s.id = r.status_id
        WHERE ${matches}`,
    ]);
    return { items, page, pageSize, total };
  }

  /** One query for all rows. Prisma's own would be one more for each kind of related row. */
  private read(userId: string, rest: Prisma.Sql): Promise<RequestDto[]> {
    return this.prisma.$queryRaw<RequestDto[]>`
      SELECT
        r.id, r.title, r.description, r.pinned,
        r.created_at AS "createdAt",
        r.updated_at AS "updatedAt",
        json_build_object('id', c.id, 'name', c.name) AS category,
        json_build_object(
          'id', s.id, 'name', s.name, 'color', s.color, 'progress', s.progress
        ) AS status,
        CASE WHEN u.id IS NOT NULL THEN
          json_build_object('id', u.id, 'displayName', u.display_name)
        END AS author,
        (SELECT count(*)::int FROM votes v WHERE v.request_id = r.id) AS "voteCount",
        EXISTS (
          SELECT 1 FROM votes v
          WHERE v.request_id = r.id AND v.user_id = ${userId}::uuid
        ) AS "hasVoted",
        (
          SELECT count(*)::int FROM comments m
          WHERE m.request_id = r.id AND m.status = 'visible'
        ) AS "commentCount"
      FROM requests r
      JOIN categories c ON c.id = r.category_id
      JOIN statuses s ON s.id = r.status_id
      LEFT JOIN users u ON u.id = r.author_id
      ${rest}`;
  }
}

/** The filters of a query. Every value is a parameter, never a part of the SQL text. */
function matching(query: ListRequestsQuery, userId: string): Prisma.Sql {
  const conditions = [Prisma.sql`true`];
  if (query.status) {
    conditions.push(Prisma.sql`r.status_id = ${query.status}::uuid`);
  }
  if (query.category) {
    conditions.push(Prisma.sql`r.category_id = ${query.category}::uuid`);
  }
  if (query.mine) conditions.push(Prisma.sql`r.author_id = ${userId}::uuid`);
  // Not true for null, "closed without work".
  if (query.open) conditions.push(Prisma.sql`s.progress < 100`);
  if (query.q) {
    // These three signs have a meaning in a pattern.
    const pattern = `%${query.q.replaceAll(/[\\%_]/g, String.raw`\$&`)}%`;
    conditions.push(
      Prisma.sql`(r.title ILIKE ${pattern} OR r.description ILIKE ${pattern})`,
    );
  }
  return Prisma.join(conditions, ' AND ');
}
