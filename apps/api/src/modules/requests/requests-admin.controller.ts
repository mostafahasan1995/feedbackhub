import { Body, Controller, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiProblem } from '../../common/api-problem.js';
import {
  type AuthenticatedUser,
  CurrentUser,
  Roles,
} from '../../common/auth/index.js';
import { IdParam } from '../../common/id-param.js';
import { RequestDto, TriageRequestDto } from './requests.dto.js';
import { RequestsService } from './requests.service.js';

@ApiTags('admin')
@ApiBearerAuth()
@ApiProblem(401)
@ApiProblem(403, 'Not an admin')
@Roles('admin')
@Controller('admin/requests')
export class RequestsAdminController {
  constructor(private readonly requests: RequestsService) {}

  @Patch(':id')
  @ApiOkResponse({ type: RequestDto })
  @ApiProblem(400)
  @ApiProblem(404)
  triage(
    @IdParam() id: string,
    @Body() body: TriageRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RequestDto> {
    return this.requests.triage(id, body, user.id);
  }
}
