import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/index.js';
import { TaxonomyModule } from '../taxonomy/index.js';
import { RequestsController } from './requests.controller.js';
import { RequestsService } from './requests.service.js';

@Module({
  imports: [SettingsModule, TaxonomyModule],
  controllers: [RequestsController],
  providers: [RequestsService],
})
export class RequestsModule {}
