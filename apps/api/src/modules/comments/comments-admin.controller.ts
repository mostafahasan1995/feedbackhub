import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiProblem } from '../../common/api-problem.js';
import { Roles } from '../../common/auth/index.js';
import { IdParam } from '../../common/id-param.js';
import {
  ApproveCommentDto,
  CommentDto,
  ListQueueQuery,
  QueuedCommentDto,
} from './comments.dto.js';
import { CommentsService } from './comments.service.js';

@ApiTags('admin')
@ApiBearerAuth()
@ApiProblem(401)
@ApiProblem(403, 'Not an admin')
@Roles('admin')
@Controller('admin/comments')
export class CommentsAdminController {
  constructor(private readonly comments: CommentsService) {}

  /** What waits for approval, the oldest first. */
  @Get()
  @ApiOkResponse({ type: [QueuedCommentDto] })
  @ApiProblem(400)
  queue(@Query() _query: ListQueueQuery): Promise<QueuedCommentDto[]> {
    return this.comments.queue();
  }

  @Post(':id/approve')
  @HttpCode(200)
  @ApiOkResponse({ type: CommentDto })
  @ApiProblem(400)
  @ApiProblem(404)
  @ApiProblem(409, 'code "comment_changed": the author has just changed it')
  approve(
    @IdParam() id: string,
    @Body() { updatedAt }: ApproveCommentDto,
  ): Promise<CommentDto> {
    return this.comments.approve(id, updatedAt);
  }
}
