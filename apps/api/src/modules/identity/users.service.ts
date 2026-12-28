import {
  BadGatewayException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/auth/index.js';
import { cutToFit } from '../../common/text.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { SettingsService, type SettingValue } from '../settings/index.js';
import { IdentityAdmin } from './identity-admin.js';
import { InvitationsService } from './invitations.service.js';
import { nameLength } from './me.dto.js';
import { InvalidTokenException, type TokenClaims } from './token.service.js';

class RegistrationRefusedException extends ForbiddenException {
  constructor(reason: string) {
    super(reason, { errorCode: 'registration_refused' });
  }
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly identity: IdentityAdmin,
    private readonly invitations: InvitationsService,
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

  /**
   * Deletes the account here and in Keycloak, or in neither. Votes, settings and the used
   * invitation go with the user, and requests and comments stay without an author, by the rules
   * of the database. An invitation that is still open is deleted here.
   *
   * One case is left: Keycloak has deleted the user, and then its answer or our commit is lost.
   * The user is still here and can call this again as long as the token lives.
   *
   * @param confirmedEmail the address in the token, when Keycloak has confirmed it. Without that,
   * anybody could remove the invitation of somebody else by typing their address.
   */
  async remove(
    { id, roles }: AuthenticatedUser,
    confirmedEmail: string | undefined,
  ): Promise<void> {
    if (roles.includes('admin')) {
      throw new ConflictException('An admin cannot delete their own account.', {
        errorCode: 'admin_account',
      });
    }
    await this.alone(
      id,
      async (transaction) => {
        // The requests first, as when somebody deletes one of them. In another order the two
        // could wait for each other in a circle.
        await transaction.$queryRaw`
          SELECT 1 FROM requests r
          WHERE r.author_id = ${id}::uuid
            OR EXISTS (
              SELECT 1 FROM comments c
              WHERE c.request_id = r.id AND c.author_id = ${id}::uuid
            )
          ORDER BY r.id
          FOR NO KEY UPDATE`;
        const { count } = await transaction.user.deleteMany({ where: { id } });
        // A second call of the same moment. The first one did everything.
        if (count === 0) return;
        await transaction.deletedUser.create({ data: { id } });
        // After the user, as in `register`: first the user, then the invitation.
        if (confirmedEmail) {
          await this.invitations.withdraw(transaction, confirmedEmail);
        }
        await this.identity.deleteUser(id).catch((error: unknown) => {
          this.logger.error(error);
          throw new BadGatewayException(
            'The sign-in service did not delete the account, so nothing was deleted.',
            { errorCode: 'identity_provider_failed' },
          );
        });
      },
      // More than the calls to Keycloak may take: it must not end between them and the commit.
      { timeout: 30_000 },
    );
  }

  private async register(claims: TokenClaims) {
    const { sub: id, email } = claims;
    // Before the transaction: the settings would need a second connection inside of it.
    const policy = await this.settings.get('registration.policy');
    const refusal = await this.refusal(claims, policy);
    return this.alone(id, async (transaction) => {
      const existing = await transaction.user.findUnique({ where: { id } });
      if (existing) return existing;
      if (await transaction.deletedUser.findUnique({ where: { id } })) {
        throw new InvalidTokenException();
      }
      if (refusal) throw refusal;
      const user = await transaction.user.create({
        data: { id, email, displayName: displayNameOf(claims) },
      });
      // Also when anyone may register: the admin's list says who has come.
      const invited =
        claims.emailVerified &&
        (await this.invitations.accept(transaction, email, id));
      if (policy === 'invite_only' && !invited && !isAdmin(claims)) {
        // The user that was just written goes with the transaction.
        throw new RegistrationRefusedException(
          'Registration is by invitation only, and there is no open invitation for your email address.',
        );
      }
      return user;
    });
  }

  /** The first sign-in and the deletion of one account wait for each other. */
  private alone<T>(
    id: string,
    work: (transaction: Prisma.TransactionClient) => Promise<T>,
    options?: { timeout: number },
  ): Promise<T> {
    return this.prisma.$transaction(async (transaction) => {
      await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`account ${id}`}, 0))`;
      return work(transaction);
    }, options);
  }

  /** Why the policy keeps this new person out, or nothing. The invitation comes later. */
  private async refusal(
    claims: TokenClaims,
    policy: SettingValue<'registration.policy'>,
  ) {
    if (policy === 'open' || isAdmin(claims)) return;
    const { email, emailVerified } = claims;

    if (!emailVerified) {
      return new RegistrationRefusedException(
        'Your email address is not verified.',
      );
    }
    if (policy === 'invite_only') return;
    const allowed = await this.settings.get('registration.allowedDomains');
    const domain = email.slice(email.lastIndexOf('@') + 1).toLowerCase();
    if (allowed.some((item) => item.toLowerCase() === domain)) return;
    return new RegistrationRefusedException(
      'Registration is not open for the domain of your email address.',
    );
  }
}

const isAdmin = ({ roles }: Pick<TokenClaims, 'roles'>) =>
  roles.includes('admin');

/** Nobody can be asked for another name here, so there is always one. */
const displayNameOf = ({ name = '', email }: TokenClaims) =>
  cutToFit(name, nameLength) ??
  cutToFit(email.split('@')[0], nameLength) ??
  'User';
