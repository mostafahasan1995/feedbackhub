import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiProblem } from '../../common/api-problem.js';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../../common/auth/index.js';
import { ListRequestsQuery, RequestPageDto } from './requests.dto.js';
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
}
