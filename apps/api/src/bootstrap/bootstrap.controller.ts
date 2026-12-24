import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ProblemDto } from '../common/problem.dto.js';
import { AuthenticatedUser, CurrentUser } from '../modules/identity/index.js';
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
  @ApiUnauthorizedResponse({ type: ProblemDto })
  @ApiForbiddenResponse({
    type: ProblemDto,
    description: 'code "registration_refused": this person may not register',
  })
  async get(@CurrentUser() user: AuthenticatedUser): Promise<BootstrapDto> {
    const [client, categories, statuses] = await Promise.all([
      this.settings.forClient(),
      this.taxonomy.activeCategories(),
      this.taxonomy.activeStatuses(),
    ]);
    return { user, ...client, categories, statuses };
  }
}
