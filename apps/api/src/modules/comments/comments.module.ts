import { Module } from '@nestjs/common';
import { RequestsModule } from '../requests/index.js';
import { CommentsController } from './comments.controller.js';
import { CommentsService } from './comments.service.js';

@Module({
  imports: [RequestsModule],
  controllers: [CommentsController],
  providers: [CommentsService],
})
export class CommentsModule {}
