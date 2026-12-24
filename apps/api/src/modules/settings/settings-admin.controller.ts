import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiProblem } from '../../common/api-problem.js';
import {
  type AuthenticatedUser,
  CurrentUser,
  Roles,
} from '../../common/auth/index.js';
import { AppSettingsDto, UpdateAppSettingsDto } from './settings.dto.js';
import { SettingsService } from './settings.service.js';

@ApiTags('admin')
@ApiBearerAuth()
@ApiProblem(401)
@ApiProblem(403, 'Not an admin')
@Roles('admin')
@Controller('admin/settings')
export class SettingsAdminController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @ApiOkResponse({ type: AppSettingsDto })
  all(): Promise<AppSettingsDto> {
    return this.settings.forAdmin();
  }

  /** Counts from the next request on, for everybody who has no own value. */
  @Patch()
  @ApiOkResponse({ type: AppSettingsDto })
  @ApiProblem(400)
  update(
    @Body() changes: UpdateAppSettingsDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<AppSettingsDto> {
    return this.settings.update(changes, user.id);
  }
}
