import { ApiProperty } from '@nestjs/swagger';
import { type Role, roles } from './roles.js';

/** The signed-in user. The roles come from the token, the rest from our database. */
export class AuthenticatedUser {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'alice@feedbackhub.test' })
  email: string;

  @ApiProperty({ example: 'Alice Haddad' })
  displayName: string;

  @ApiProperty({ enum: roles, isArray: true })
  roles: Role[];
}
