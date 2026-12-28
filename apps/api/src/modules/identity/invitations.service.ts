import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isTaken } from '../../database/errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { InvitationDto } from './invitations.dto.js';

const columns = {
  id: true,
  email: true,
  createdAt: true,
  acceptedAt: true,
} satisfies Prisma.InvitationSelect;

/** Who may register while the policy is `invite_only`. The table holds small letters only. */
@Injectable()
export class InvitationsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The newest first. */
  list(): Promise<InvitationDto[]> {
    return this.prisma.invitation.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      select: columns,
    });
  }

  async add(email: string): Promise<InvitationDto> {
    try {
      return await this.prisma.invitation.create({
        data: { email: email.toLowerCase() },
        select: columns,
      });
    } catch (error) {
      if (!isTaken(error)) throw error;
      throw new ConflictException('This address is already invited.', {
        errorCode: 'already_invited',
      });
    }
  }

  async remove(id: string): Promise<void> {
    const { count } = await this.prisma.invitation.deleteMany({
      where: { id },
    });
    if (count === 0) {
      throw new NotFoundException('There is no invitation with this id.');
    }
  }

  /**
   * Uses up the invitation of a new user, in the transaction that creates them. False when there
   * is none, or somebody has used it: of two at the same moment, the second waits for the first.
   */
  async accept(
    transaction: Prisma.TransactionClient,
    email: string,
    userId: string,
  ): Promise<boolean> {
    const { count } = await transaction.invitation.updateMany({
      where: { email: email.toLowerCase(), acceptedAt: null },
      data: { acceptedAt: new Date(), acceptedBy: userId },
    });
    return count === 1;
  }

  /** Deletes the open invitation for this address, in the transaction that deletes its account. */
  async withdraw(
    transaction: Prisma.TransactionClient,
    email: string,
  ): Promise<void> {
    await transaction.invitation.deleteMany({
      where: { email: email.toLowerCase(), acceptedAt: null },
    });
  }
}
