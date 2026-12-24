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
  CreateRequestDto,
  ListRequestsQuery,
  RequestDto,
  RequestPageDto,
  UpdateRequestDto,
} from './requests.dto.js';
import { RequestsService } from './requests.service.js';

@ApiTags('requests')
@ApiBearerAuth()
@ApiProblem(401)
@Controller('requests')
export class RequestsController {
  constructor(private readonly requests: RequestsService) {}

  /** Pinned first, then the sort, then the id. */
  @Get()
  @ApiOkResponse({ type: RequestPageDto })
  @ApiProblem(400)
  list(
    @Query() query: ListRequestsQuery,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RequestPageDto> {
    return this.requests.list(query, user.id);
  }

  @Post()
  @ApiCreatedResponse({ type: RequestDto })
  @ApiProblem(400)
  @ApiProblem(429, 'The daily limit. "Retry-After" says how many seconds')
  create(
    @Body() body: CreateRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RequestDto> {
    return this.requests.create(body, user.id);
  }

  @Get(':id')
  @ApiOkResponse({ type: RequestDto })
  @ApiProblem(404)
  one(
    @IdParam() id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RequestDto> {
    return this.requests.one(id, user.id);
  }

  @Patch(':id')
  @ApiOkResponse({ type: RequestDto })
  @ApiProblem(400)
  @ApiProblem(403, 'Not the author')
  @ApiProblem(404)
  update(
    @IdParam() id: string,
    @Body() body: UpdateRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RequestDto> {
    return this.requests.update(id, body, user);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiProblem(403, 'Neither the author nor an admin')
  @ApiProblem(404)
  remove(
    @IdParam() id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    return this.requests.remove(id, user);
  }
}
