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
      select: { id: true, name: true },
    });
  }

  activeStatuses(): Promise<StatusDto[]> {
    return this.prisma.status.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        color: true,
        progress: true,
        isDefault: true,
      },
    });
  }
}
