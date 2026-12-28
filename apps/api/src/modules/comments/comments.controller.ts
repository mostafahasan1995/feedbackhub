import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiProblem } from '../../common/api-problem.js';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../../common/auth/index.js';
import { IdParam } from '../../common/id-param.js';
import {
  CommentDto,
  CommentPageDto,
  ListCommentsQuery,
  WriteCommentDto,
} from './comments.dto.js';
import { CommentsService } from './comments.service.js';

@ApiTags('comments')
@ApiBearerAuth()
@ApiProblem(401)
@Controller()
export class CommentsController {
  constructor(private readonly comments: CommentsService) {}

  /** The oldest first, one page. */
  @Get('requests/:id/comments')
  @ApiOkResponse({ type: CommentPageDto })
  @ApiProblem(400)
  @ApiProblem(404)
  list(
    @IdParam() requestId: string,
    @Query() query: ListCommentsQuery,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<CommentPageDto> {
    return this.comments.list(requestId, query, user);
  }

  @Post('requests/:id/comments')
  @ApiCreatedResponse({ type: CommentDto })
  @ApiProblem(400)
  @ApiProblem(404)
  create(
    @IdParam() requestId: string,
    @Body() { body }: WriteCommentDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<CommentDto> {
    return this.comments.create(requestId, body, user);
  }

  @Patch('comments/:id')
  @ApiOkResponse({ type: CommentDto })
  @ApiProblem(400)
  @ApiProblem(403, 'Not the author')
  @ApiProblem(404)
  update(
    @IdParam() id: string,
    @Body() { body }: WriteCommentDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<CommentDto> {
    return this.comments.update(id, body, user);
  }

  @Delete('comments/:id')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiProblem(403, 'Neither the author nor an admin')
  @ApiProblem(404)
  remove(
    @IdParam() id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    return this.comments.remove(id, user);
  }
}
