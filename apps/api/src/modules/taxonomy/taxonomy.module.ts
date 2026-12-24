import { Module } from '@nestjs/common';
import {
  CategoriesAdminController,
  StatusesAdminController,
} from './taxonomy-admin.controllers.js';
import { TaxonomyAdminService } from './taxonomy-admin.service.js';
import { TaxonomyService } from './taxonomy.service.js';

@Module({
  controllers: [CategoriesAdminController, StatusesAdminController],
  providers: [TaxonomyService, TaxonomyAdminService],
  exports: [TaxonomyService],
})
export class TaxonomyModule {}
