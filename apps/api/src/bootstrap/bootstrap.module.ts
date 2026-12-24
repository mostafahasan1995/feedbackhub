import { Module } from '@nestjs/common';
import { SettingsModule } from '../modules/settings/index.js';
import { TaxonomyModule } from '../modules/taxonomy/index.js';
import { BootstrapController } from './bootstrap.controller.js';

@Module({
  imports: [SettingsModule, TaxonomyModule],
  controllers: [BootstrapController],
})
export class BootstrapModule {}
