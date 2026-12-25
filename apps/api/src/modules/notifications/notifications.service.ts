import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { SettingsService } from '../settings/index.js';

/** Writes down which emails have to go out. `MailWorker` sends them. */
@Injectable()
export class NotificationsService {
  constructor(private readonly settings: SettingsService) {}

  /**
   * Others can see this comment now. Call it in the transaction that makes it so: the comment and
   * its email are saved together or not at all.
   */
  async commentAppeared(
    transaction: Prisma.TransactionClient,
    commentId: string,
  ): Promise<void> {
    // The lock keeps the reader here until the row is written. When they are deleting their
    // account at this moment, this waits, finds nobody, and the comment is saved without an email.
    const [reader] = await transaction.$queryRaw<{ id: string }[]>`
      SELECT u.id
      FROM comments c
      JOIN requests r ON r.id = c.request_id
      JOIN users u ON u.id = r.author_id
      WHERE c.id = ${commentId}::uuid
        AND c.author_id IS DISTINCT FROM r.author_id
      FOR KEY SHARE OF u`;
    if (!reader) return;
    const wanted = await this.settings.forPerson(
      reader.id,
      'notifications.emailOnComment',
      transaction,
    );
    if (!wanted) return;
    await transaction.outboxEmail.createMany({
      data: { commentId, recipientId: reader.id },
      // An approval after an edit: the email was written at the first one.
      skipDuplicates: true,
    });
  }
}
