import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isStillReferenced } from '../../database/errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type {
  AdminCategoryDto,
  AdminStatusDto,
  CreateCategoryDto,
  CreateStatusDto,
  UpdateCategoryDto,
  UpdateStatusDto,
} from './taxonomy-admin.dto.js';

interface Kinds {
  category: {
    item: AdminCategoryDto;
    create: CreateCategoryDto;
    update: UpdateCategoryDto;
  };
  status: {
    item: AdminStatusDto;
    create: CreateStatusDto;
    update: UpdateStatusDto;
  };
}
type Kind = keyof Kinds;

const common = {
  id: true,
  name: true,
  nameAr: true,
  isActive: true,
  _count: { select: { requests: true } },
} as const;
const columns = {
  category: common,
  status: { ...common, color: true, progress: true, isDefault: true },
};

/**
 * Both tables have the fields that this service uses for both. Prisma gives each table a type of
 * its own, so the one of the table with more columns stands for the two.
 */
const table = (client: Prisma.TransactionClient, kind: Kind) =>
  client[kind] as Prisma.TransactionClient['status'];

/** What an admin does with the two lists that people choose from. */
@Injectable()
export class TaxonomyAdminService {
  constructor(private readonly prisma: PrismaService) {}

  list<K extends Kind>(kind: K): Promise<Kinds[K]['item'][]> {
    return this.read(this.prisma, kind);
  }

  add<K extends Kind>(
    kind: K,
    data: Kinds[K]['create'],
  ): Promise<Kinds[K]['item']> {
    return this.alone(async (transaction) => {
      const all = await this.read(transaction, kind);
      checkNames(all, data);
      const { _max } = await table(transaction, kind).aggregate({
        _max: { sortOrder: true },
      });
      const { id } = await table(transaction, kind).create({
        data: Object.assign(
          { sortOrder: (_max.sortOrder ?? 0) + 1 },
          data as CreateStatusDto,
        ),
        select: { id: true },
      });
      return this.one(transaction, kind, id);
    });
  }

  change<K extends Kind>(
    kind: K,
    id: string,
    data: Kinds[K]['update'],
  ): Promise<Kinds[K]['item']> {
    return this.alone(async (transaction) => {
      const all = await this.read(transaction, kind);
      const item = all.find((one) => one.id === id);
      if (!item) throw notFound();
      checkNames(all, data, id);

      const inUse = data.isActive ?? item.isActive;
      if ((isDefault(item) || isDefault(data)) && !inUse) {
        throw new ConflictException(
          'The status of new requests has to be in use.',
          { errorCode: 'default_status' },
        );
      }
      if (!inUse) checkLastCategory(kind, all, id);
      if (isDefault(data) && !isDefault(item)) {
        // Both steps or none. The database takes only one default at a time.
        await transaction.status.updateMany({
          where: { isDefault: true },
          data: { isDefault: false },
        });
      }
      await table(transaction, kind).update({ where: { id }, data });
      return this.one(transaction, kind, id);
    });
  }

  order<K extends Kind>(kind: K, ids: string[]): Promise<Kinds[K]['item'][]> {
    return this.alone(async (transaction) => {
      const all = await this.read(transaction, kind);
      const known = new Set(all.map(({ id }) => id));
      if (ids.length !== known.size || !ids.every((id) => known.has(id))) {
        throw new ConflictException(
          'The list has changed. Load it again before you sort it.',
          { errorCode: 'list_changed' },
        );
      }
      for (const [index, id] of ids.entries()) {
        await table(transaction, kind).update({
          where: { id },
          data: { sortOrder: index + 1 },
        });
      }
      return this.read(transaction, kind);
    });
  }

  async remove(kind: Kind, id: string): Promise<void> {
    try {
      await this.alone(async (transaction) => {
        const all = await this.read(transaction, kind);
        const item = all.find((one) => one.id === id);
        if (!item) throw notFound();
        if (isDefault(item)) {
          throw new ConflictException('New requests need this status.', {
            errorCode: 'default_status',
          });
        }
        checkLastCategory(kind, all, id);
        // The database knows better than a count: a request can arrive in this moment.
        await table(transaction, kind).delete({ where: { id } });
      });
    } catch (error) {
      if (!isStillReferenced(error)) throw error;
      const { requestCount } = await this.one(this.prisma, kind, id);
      throw new ConflictException(
        `${requestCount} request${requestCount === 1 ? ' uses' : 's use'} it. Retire it instead.`,
        { errorCode: 'in_use' },
      );
    }
  }

  /**
   * Changes of the lists wait for each other. A name, the order, "exactly one default" and "one
   * category in use" depend on more than one row, and so on what another admin does meanwhile.
   */
  private alone<T>(
    work: (transaction: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(async (transaction) => {
      await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('taxonomy', 0))`;
      return work(transaction);
    });
  }

  private async one<K extends Kind>(
    client: Prisma.TransactionClient,
    kind: K,
    id: string,
  ): Promise<Kinds[K]['item']> {
    const [item] = await this.read(client, kind, { id });
    if (!item) throw notFound();
    return item;
  }

  private async read<K extends Kind>(
    client: Prisma.TransactionClient,
    kind: K,
    where = {},
  ): Promise<Kinds[K]['item'][]> {
    const rows = await table(client, kind).findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: columns[kind] as (typeof columns)['status'],
    });
    return rows.map(({ _count, ...item }) => ({
      ...item,
      requestCount: _count.requests,
    }));
  }
}

const isDefault = (item: object) =>
  'isDefault' in item && item.isDefault === true;

const notFound = () => new NotFoundException('There is nothing with this id.');

/** For the statuses, the default one is always in use. The categories have no default. */
function checkLastCategory(
  kind: Kind,
  all: { id: string; isActive: boolean }[],
  id: string,
): void {
  if (kind !== 'category') return;
  const inUse = all.filter(({ isActive }) => isActive);
  if (inUse.length !== 1 || inUse[0].id !== id) return;
  throw new ConflictException(
    'This is the last category in use. Without it nobody could submit a request.',
    { errorCode: 'last_category' },
  );
}

interface Names {
  name?: string;
  nameAr?: string | null;
}

/** "bug" beside "Bug" would be a trap. The database compares with capitals, so this is ours. */
function checkNames(
  all: ({ id: string } & Names)[],
  { name, nameAr }: Names,
  own?: string,
): void {
  const others = all.filter(({ id }) => id !== own);
  const plain = (text: string) => text.normalize('NFC').toLowerCase();
  const isTaken = (key: keyof Names, text?: string | null) =>
    text != null &&
    others.some(
      ({ [key]: used }) => used != null && plain(used) === plain(text),
    );
  if (isTaken('name', name)) {
    throw new ConflictException('That name is already used.', {
      errorCode: 'name_taken',
    });
  }
  if (isTaken('nameAr', nameAr)) {
    throw new ConflictException('That Arabic name is already used.', {
      errorCode: 'name_ar_taken',
    });
  }
}
