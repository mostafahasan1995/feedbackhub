import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiProblem } from '../common/api-problem.js';
import { AuthenticatedUser, CurrentUser } from '../common/auth/index.js';
import { SettingsService } from '../modules/settings/index.js';
import { TaxonomyService } from '../modules/taxonomy/index.js';
import { BootstrapDto } from './bootstrap.dto.js';

@ApiTags('bootstrap')
@ApiBearerAuth()
@Controller('bootstrap')
export class BootstrapController {
  constructor(
    private readonly settings: SettingsService,
    private readonly taxonomy: TaxonomyService,
  ) {}

  @Get()
  @ApiOkResponse({ type: BootstrapDto })
  @ApiProblem(401)
  @ApiProblem(403, 'code "registration_refused": this person may not register')
  async get(@CurrentUser() user: AuthenticatedUser): Promise<BootstrapDto> {
    const [client, categories, statuses] = await Promise.all([
      this.settings.forClient(user.id),
      this.taxonomy.activeCategories(),
      this.taxonomy.activeStatuses(),
    ]);
    return { user, ...client, categories, statuses };
  }
}
