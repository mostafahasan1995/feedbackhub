import { Module } from '@nestjs/common';
import { SettingsModule } from '../modules/settings/index.js';
import { BootstrapController } from './bootstrap.controller.js';

@Module({
  imports: [SettingsModule],
  controllers: [BootstrapController],
})
export class BootstrapModule {}
