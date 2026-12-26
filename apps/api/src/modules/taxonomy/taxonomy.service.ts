import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import type { CategoryDto, StatusDto } from './taxonomy.dto.js';

@Injectable()
export class TaxonomyService {
  constructor(private readonly prisma: PrismaService) {}

  activeCategories(): Promise<CategoryDto[]> {
    return this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, nameAr: true },
    });
  }

  activeStatuses(): Promise<StatusDto[]> {
    return this.prisma.status.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        nameAr: true,
        color: true,
        progress: true,
        isDefault: true,
      },
    });
  }

  /** A retired category stays on old requests, but nobody can choose it any more. */
  async isActiveCategory(id: string): Promise<boolean> {
    return (
      (await this.prisma.category.count({ where: { id, isActive: true } })) > 0
    );
  }

  async isActiveStatus(id: string): Promise<boolean> {
    return (
      (await this.prisma.status.count({ where: { id, isActive: true } })) > 0
    );
  }

  /** The status of a new request. */
  async defaultStatusId(): Promise<string> {
    const { id } = await this.prisma.status.findFirstOrThrow({
      where: { isDefault: true },
      select: { id: true },
    });
    return id;
  }
}
