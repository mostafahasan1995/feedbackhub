import { Module } from '@nestjs/common';
import { TaxonomyModule } from '../taxonomy/index.js';
import { SettingsAdminController } from './settings-admin.controller.js';
import { SettingsService } from './settings.service.js';

@Module({
  imports: [TaxonomyModule],
  controllers: [SettingsAdminController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
