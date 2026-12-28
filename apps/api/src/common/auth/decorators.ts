import {
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';
import type { Role } from './roles.js';
import type { AuthenticatedUser } from './authenticated-user.dto.js';

export const IS_PUBLIC = 'isPublic';
export const REQUIRED_ROLES = 'requiredRoles';

export type AuthenticatedRequest = Request & {
  user: AuthenticatedUser;
  /** Not a part of the user, whom `GET /bootstrap` sends to the browser. */
  confirmedEmail?: string;
};

/** No token needed. Only for the health routes. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** The user needs one of these roles. */
export const Roles = (...required: Role[]) =>
  SetMetadata(REQUIRED_ROLES, required);

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);

/** The address in the token. Undefined when the token does not say that it is confirmed. */
export const ConfirmedEmail = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().confirmedEmail,
);
