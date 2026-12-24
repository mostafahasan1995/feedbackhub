import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/index.js';
import { RequestsModule } from '../requests/index.js';
import { SettingsModule } from '../settings/index.js';
import { CommentsAdminController } from './comments-admin.controller.js';
import { CommentsController } from './comments.controller.js';
import { CommentsService } from './comments.service.js';

@Module({
  imports: [NotificationsModule, RequestsModule, SettingsModule],
  controllers: [CommentsController, CommentsAdminController],
  providers: [CommentsService],
})
export class CommentsModule {}
