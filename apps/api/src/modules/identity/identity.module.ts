import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { SettingsModule } from '../settings/index.js';
import { AuthGuard } from './auth.guard.js';
import { IdentityAdmin } from './identity-admin.js';
import { InvitationsController } from './invitations.controller.js';
import { InvitationsService } from './invitations.service.js';
import { MeController } from './me.controller.js';
import { TokenService } from './token.service.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [SettingsModule],
  controllers: [MeController, InvitationsController],
  providers: [
    TokenService,
    UsersService,
    IdentityAdmin,
    InvitationsService,
    // Global: a route without a decorator needs a token.
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class IdentityModule {}
