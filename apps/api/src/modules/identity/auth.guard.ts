import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  type AuthenticatedRequest,
  IS_PUBLIC,
  REQUIRED_ROLES,
  type Role,
} from '../../common/auth/index.js';
import { InvalidTokenException, TokenService } from './token.service.js';
import { UsersService } from './users.service.js';

/** Runs before every route: token, then role, then the first login. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [, token] =
      /^Bearer (\S+)$/i.exec(request.headers.authorization ?? '') ?? [];
    if (!token) throw new InvalidTokenException();
    const claims = await this.tokens.verify(token);

    const required = this.reflector.getAllAndOverride<Role[] | undefined>(
      REQUIRED_ROLES,
      targets,
    );
    if (required && !required.some((role) => claims.roles.includes(role))) {
      throw new ForbiddenException('Your role does not allow this.');
    }

    request.user = await this.users.signIn(claims);
    if (claims.emailVerified) request.confirmedEmail = claims.email;
    return true;
  }
}
