import { Body, Controller, Delete, Get, HttpCode, Patch } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiProblem } from '../../common/api-problem.js';
import {
  type AuthenticatedUser,
  ConfirmedEmail,
  CurrentUser,
} from '../../common/auth/index.js';
import { SettingsService, UpdateOwnSettingsDto } from '../settings/index.js';
import { MeDto, UpdateMeDto } from './me.dto.js';
import { UsersService } from './users.service.js';

/** The user comes from the token only, so nobody can name another one. */
@ApiTags('me')
@ApiBearerAuth()
@ApiProblem(401)
@Controller('me')
export class MeController {
  constructor(
    private readonly users: UsersService,
    private readonly settings: SettingsService,
  ) {}

  @Get()
  @ApiOkResponse({ type: MeDto })
  async me(@CurrentUser() user: AuthenticatedUser): Promise<MeDto> {
    const { id, email, displayName } = await this.users.mustExist(user.id);
    return { id, email, displayName, ...(await this.settings.forUser(id)) };
  }

  @Patch()
  @ApiOkResponse({ type: MeDto })
  @ApiProblem(400)
  async update(
    @Body() { displayName }: UpdateMeDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<MeDto> {
    if (displayName !== undefined) {
      await this.users.rename(user.id, displayName);
    }
    return this.me(user);
  }

  /** Also in Keycloak. What the user wrote stays, without a name. */
  @Delete()
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiProblem(409, 'code "admin_account": an admin cannot leave this way')
  @ApiProblem(502, 'Keycloak did not delete the user, so nothing was deleted')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @ConfirmedEmail() confirmedEmail: string | undefined,
  ): Promise<void> {
    return this.users.remove(user, confirmedEmail);
  }

  /** Null removes the own value, so the app's value counts again. */
  @Patch('settings')
  @ApiOkResponse({ type: MeDto })
  @ApiProblem(400)
  async updateSettings(
    @Body() changes: UpdateOwnSettingsDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<MeDto> {
    await this.settings.updateOwn(changes, user.id);
    return this.me(user);
  }
}
