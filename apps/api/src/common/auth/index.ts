// Every module needs these, "settings" too, which "identity" itself uses. So they belong to no module.
export { AuthenticatedUser } from './authenticated-user.dto.js';
export {
  type AuthenticatedRequest,
  ConfirmedEmail,
  CurrentUser,
  IS_PUBLIC,
  Public,
  REQUIRED_ROLES,
  Roles,
} from './decorators.js';
export { type Role, roles } from './roles.js';
