import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/index.js';
import { MailWorker } from './mail-worker.js';
import { Mailer } from './mailer.js';
import { NotificationsService } from './notifications.service.js';

@Module({
  imports: [SettingsModule],
  providers: [NotificationsService, MailWorker, Mailer],
  exports: [NotificationsService],
})
export class NotificationsModule {}
