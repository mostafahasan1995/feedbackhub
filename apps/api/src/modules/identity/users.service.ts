import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/auth/index.js';
import { PrismaService } from '../../database/prisma.service.js';
import { SettingsService } from '../settings/index.js';
import type { TokenClaims } from './token.service.js';

class RegistrationRefusedException extends ForbiddenException {
  constructor(reason: string) {
    super(reason, { errorCode: 'registration_refused' });
  }
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  /** Finds the user of this token. The first request of a new user creates the row. */
  async signIn(claims: TokenClaims): Promise<AuthenticatedUser> {
    const user =
      (await this.prisma.user.findUnique({ where: { id: claims.sub } })) ??
      (await this.register(claims));
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      roles: claims.roles,
    };
  }

  async mustExist(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('This account does not exist.');
    return user;
  }

  async rename(id: string, displayName: string): Promise<void> {
    await this.prisma.user.updateMany({ where: { id }, data: { displayName } });
  }

  private async register(claims: TokenClaims) {
    await this.checkPolicy(claims);
    // Two first requests can arrive together: the second insert does nothing.
    await this.prisma.user.createMany({
      data: {
        id: claims.sub,
        email: claims.email,
        displayName: claims.name ?? claims.email.split('@')[0],
      },
      skipDuplicates: true,
    });
    return this.prisma.user.findUniqueOrThrow({ where: { id: claims.sub } });
  }

  private async checkPolicy({ roles, email, emailVerified }: TokenClaims) {
    if (roles.includes('admin')) return;
    if ((await this.settings.get('registration.policy')) === 'open') return;

    if (!emailVerified) {
      throw new RegistrationRefusedException(
        'Your email address is not verified.',
      );
    }
    const allowed = await this.settings.get('registration.allowedDomains');
    const domain = email.slice(email.lastIndexOf('@') + 1).toLowerCase();
    if (!allowed.some((item) => item.toLowerCase() === domain)) {
      throw new RegistrationRefusedException(
        'Registration is not open for the domain of your email address.',
      );
    }
  }
}
