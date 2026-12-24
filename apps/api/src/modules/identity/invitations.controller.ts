import { Body, Controller, Delete, Get, HttpCode, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiProblem } from '../../common/api-problem.js';
import { Roles } from '../../common/auth/index.js';
import { IdParam } from '../../common/id-param.js';
import { InvitationDto, InviteDto } from './invitations.dto.js';
import { InvitationsService } from './invitations.service.js';

@ApiTags('admin')
@ApiBearerAuth()
@ApiProblem(401)
@ApiProblem(403, 'Not an admin')
@Roles('admin')
@Controller('admin/invitations')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  /** The newest first, with those that were accepted. */
  @Get()
  @ApiOkResponse({ type: [InvitationDto] })
  list(): Promise<InvitationDto[]> {
    return this.invitations.list();
  }

  /** Sends no email. */
  @Post()
  @ApiCreatedResponse({ type: InvitationDto })
  @ApiProblem(400)
  @ApiProblem(409, 'code "already_invited"')
  add(@Body() { email }: InviteDto): Promise<InvitationDto> {
    return this.invitations.add(email);
  }

  /** An account that came from it stays. */
  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiProblem(404)
  remove(@IdParam() id: string): Promise<void> {
    return this.invitations.remove(id);
  }
}
