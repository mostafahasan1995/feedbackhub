import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/auth/index.js';
import { LimitReachedException } from '../../common/limit-reached.exception.js';
import { ValidationFailedException } from '../../common/validation.js';
import { isStillReferenced, isWithoutUser } from '../../database/errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { SettingsService } from '../settings/index.js';
import { TaxonomyService } from '../taxonomy/index.js';
import type {
  CreateRequestDto,
  ListRequestsQuery,
  RequestDto,
  RequestPageDto,
  SimilarRequestDto,
  Sort,
  TriageRequestDto,
  UpdateRequestDto,
} from './requests.dto.js';

/** The only two pieces of SQL that a sort can become. */
const orders: Record<Sort, Prisma.Sql> = {
  new: Prisma.sql`r.created_at DESC`,
  top: Prisma.sql`"voteCount" DESC`,
};

const day = 24 * 60 * 60 * 1000;

@Injectable()
export class RequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly taxonomy: TaxonomyService,
  ) {}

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

  /** @param userId decides "hasVoted" only: everybody may see every request. */
  async one(id: string, userId: string): Promise<RequestDto> {
    const [request] = await this.read(
      userId,
      Prisma.sql`WHERE r.id = ${id}::uuid`,
    );
    if (!request) throw requestNotFound();
    return request;
  }

  /**
   * Titles that share groups of three letters with this one. `similarity` compares the whole
   * titles; `word_similarity` finds the few words that somebody has typed so far.
   */
  async similar(title: string): Promise<SimilarRequestDto[]> {
    if (!(await this.settings.get('features.similarRequests'))) {
      throw new NotFoundException('Similar requests are switched off.', {
        errorCode: 'feature_disabled',
      });
    }
    // Both operators use the index. Their limits are those of PostgreSQL: 0.3 and 0.6.
    return this.prisma.$queryRaw<SimilarRequestDto[]>`
      SELECT
        r.id, r.title,
        (SELECT count(*)::int FROM votes v WHERE v.request_id = r.id) AS "voteCount"
      FROM requests r
      WHERE r.title % ${title} OR ${title} <% r.title
      ORDER BY
        greatest(similarity(r.title, ${title}), word_similarity(${title}, r.title)) DESC,
        similarity(r.title, ${title}) DESC,
        r.id
      LIMIT 5`;
  }

  /** For the other modules. Throws the 404. */
  async mustExist(id: string): Promise<void> {
    await this.owned(id);
  }

  /** The same, and nobody can delete the request until the transaction ends. */
  async hold(transaction: Prisma.TransactionClient, id: string): Promise<void> {
    const found = await transaction.$queryRaw<unknown[]>`
      SELECT 1 FROM requests WHERE id = ${id}::uuid FOR KEY SHARE`;
    if (found.length === 0) throw requestNotFound();
  }

  async create(
    { title, description, categoryId }: CreateRequestDto,
    userId: string,
  ): Promise<RequestDto> {
    await this.checkCategory(categoryId);
    const [limit, statusId] = await Promise.all([
      this.settings.get('submissions.maxPerDay'),
      this.taxonomy.defaultStatusId(),
    ]);
    const write = this.prisma.$transaction(async (transaction) => {
      // Submits of one user wait for each other here, until the end of the transaction.
      // Without this, two of them could both count "one left".
      await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`;
      await this.checkLimit(transaction, limit, userId);
      return transaction.request.create({
        data: { title, description, categoryId, statusId, authorId: userId },
        select: { id: true },
      });
    });
    const { id } = await write.catch(refuseDeletedChoice);
    return this.one(id, userId);
  }

  async update(
    id: string,
    { title, description, categoryId }: UpdateRequestDto,
    user: AuthenticatedUser,
  ): Promise<RequestDto> {
    const request = await this.owned(id);
    if (request.authorId !== user.id) {
      throw new ForbiddenException('Only the author may edit a request.');
    }
    if (categoryId && categoryId !== request.categoryId) {
      await this.checkCategory(categoryId);
    }
    const { count } = await this.prisma.request
      .updateMany({ where: { id }, data: { title, description, categoryId } })
      .catch(refuseDeletedChoice);
    if (count === 0) throw requestNotFound();
    return this.one(id, user.id);
  }

  async triage(
    id: string,
    { statusId, pinned }: TriageRequestDto,
    userId: string,
  ): Promise<RequestDto> {
    const request = await this.owned(id);
    if (
      statusId &&
      statusId !== request.statusId &&
      !(await this.taxonomy.isActiveStatus(statusId))
    ) {
      throw new ValidationFailedException([
        { field: 'statusId', message: 'must be a status that is in use' },
      ]);
    }
    const { count } = await this.prisma.request
      .updateMany({ where: { id }, data: { statusId, pinned } })
      .catch(refuseDeletedChoice);
    if (count === 0) throw requestNotFound();
    return this.one(id, userId);
  }

  async remove(id: string, user: AuthenticatedUser): Promise<void> {
    const { authorId } = await this.owned(id);
    if (authorId !== user.id && !user.roles.includes('admin')) {
      throw new ForbiddenException(
        'Only the author or an admin may delete a request.',
      );
    }
    // Votes and comments go with it, by the rules of the database.
    await this.prisma.request.deleteMany({ where: { id } });
  }

  private async owned(id: string) {
    const request = await this.prisma.request.findUnique({
      where: { id },
      select: { authorId: true, categoryId: true, statusId: true },
    });
    if (!request) throw requestNotFound();
    return request;
  }

  private async checkCategory(id: string): Promise<void> {
    if (await this.taxonomy.isActiveCategory(id)) return;
    throw new ValidationFailedException([
      { field: 'categoryId', message: 'must be a category that is in use' },
    ]);
  }

  private async checkLimit(
    transaction: Prisma.TransactionClient,
    limit: number,
    userId: string,
  ): Promise<void> {
    // With a limit of 10: the tenth newest. It is the one that has to grow older than a day.
    const blocking = await transaction.request.findFirst({
      where: { authorId: userId },
      orderBy: { createdAt: 'desc' },
      skip: limit - 1,
      select: { createdAt: true },
    });
    const wait = blocking ? blocking.createdAt.getTime() + day - Date.now() : 0;
    if (wait <= 0) return;
    throw new LimitReachedException(
      `You can submit ${limit} requests in 24 hours.`,
      'submission_limit_reached',
      Math.ceil(wait / 1000),
    );
  }

  /** One query for all rows. Prisma's own would be one more for each kind of related row. */
  private read(userId: string, rest: Prisma.Sql): Promise<RequestDto[]> {
    return this.prisma.$queryRaw<RequestDto[]>`
      SELECT
        r.id, r.title, r.description, r.pinned,
        r.created_at AS "createdAt",
        r.updated_at AS "updatedAt",
        json_build_object(
          'id', c.id, 'name', c.name, 'nameAr', c.name_ar
        ) AS category,
        json_build_object(
          'id', s.id, 'name', s.name, 'nameAr', s.name_ar,
          'color', s.color, 'progress', s.progress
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

export const requestNotFound = () =>
  new NotFoundException('There is no request with this id.');

/** An admin deleted the category or the status after the check and before the write. */
function refuseDeletedChoice(error: unknown): never {
  if (!isStillReferenced(error) || isWithoutUser(error)) throw error;
  throw new ConflictException(
    'The category or the status has just been deleted. Choose again.',
    { errorCode: 'choice_deleted' },
  );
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
    // The rule of the database for what counts as the same Arabic text. It leaves these signs
    // alone. The index is on the same two expressions.
    conditions.push(
      Prisma.sql`(
        search_text(r.title) ILIKE search_text(${pattern})
        OR search_text(r.description) ILIKE search_text(${pattern})
      )`,
    );
  }
  return Prisma.join(conditions, ' AND ');
}
