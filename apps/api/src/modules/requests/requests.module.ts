import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/index.js';
import { TaxonomyModule } from '../taxonomy/index.js';
import { RequestsAdminController } from './requests-admin.controller.js';
import { RequestsController } from './requests.controller.js';
import { RequestsService } from './requests.service.js';
import { VotesService } from './votes.service.js';

@Module({
  imports: [SettingsModule, TaxonomyModule],
  controllers: [RequestsController, RequestsAdminController],
  providers: [RequestsService, VotesService],
  exports: [RequestsService],
})
export class RequestsModule {}
