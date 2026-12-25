import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.js';
import { PrismaService } from '../../database/prisma.service.js';
import { SettingsService } from '../settings/index.js';
import { commentMail } from './comment-mail.js';
import { Mailer } from './mailer.js';

/** How long it waits when there is nothing to do. */
const PAUSE = 5000;
const TRIES = 5;

/**
 * Sends what is in the outbox. Every copy of the API has one, and no two of them take the same row.
 *
 * An email goes out at least once: when the process dies between the sending and the note that it
 * was sent, the next try sends it again. The other order could lose one.
 */
@Injectable()
export class MailWorker implements OnModuleDestroy {
  private readonly logger = new Logger(MailWorker.name);
  private readonly publicUrl: string;
  private timer?: NodeJS.Timeout;
  private stopped = false;
  private running?: Promise<void>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly mailer: Mailer,
    config: ConfigService<Env, true>,
  ) {
    this.publicUrl = config.get('PUBLIC_URL', { infer: true });
  }

  /** Looks for work from now on. Only main.ts calls it, so a test decides itself when mail goes. */
  start(): void {
    void this.run().finally(() => {
      if (!this.stopped) this.timer = setTimeout(() => this.start(), PAUSE);
    });
  }

  /** Sends everything that is due. It never fails: what goes wrong is in the log. */
  run(): Promise<void> {
    this.running ??= this.sendAll().finally(() => (this.running = undefined));
    return this.running;
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.running;
  }

  private async sendAll(): Promise<void> {
    try {
      while (!this.stopped) {
        const row = await this.take();
        if (!row) return;
        await this.send(row);
      }
    } catch (error) {
      // The database does not answer. The next round tries again.
      this.logger.error(error);
    }
  }

  /**
   * Takes one row by moving its next try into the future: 1, 2, 4, 8 and 16 minutes. The
   * transaction ends before the sending, so a slow mail server holds no lock. When this process
   * dies, the row is free again after that time.
   */
  private async take(): Promise<Row | undefined> {
    const [row] = await this.prisma.$queryRaw<Row[]>`
      UPDATE outbox SET
        attempts = attempts + 1,
        next_try_at = now() + interval '1 minute' * power(2, attempts)
      WHERE comment_id = (
        SELECT o.comment_id
        FROM outbox o
        JOIN comments c ON c.id = o.comment_id
        WHERE o.sent_at IS NULL
          AND o.attempts < ${TRIES}
          AND o.next_try_at <= now()
          -- Changed since, and waiting for approval again.
          AND c.status = 'visible'
        ORDER BY o.next_try_at, c.created_at, c.id
        LIMIT 1
        FOR UPDATE OF o SKIP LOCKED
      )
      RETURNING comment_id AS "commentId", attempts`;
    return row;
  }

  private async send({ commentId, attempts }: Row): Promise<void> {
    const where = { commentId };
    try {
      const email = await this.prisma.outboxEmail.findUnique({
        where: { ...where, comment: { status: 'visible' } },
        select: {
          recipient: true,
          comment: {
            select: {
              body: true,
              author: { select: { displayName: true } },
              request: { select: { id: true, title: true } },
            },
          },
        },
      });
      // Deleted, or changed, in the moment since it was taken.
      if (!email) return;
      const { recipient, comment } = email;
      const language = await this.settings.forPerson(
        recipient.id,
        'ui.language',
      );
      await this.mailer.send({
        id: commentId,
        to: recipient.email,
        ...commentMail(language, {
          reader: recipient.displayName,
          writer: comment.author?.displayName ?? null,
          title: comment.request.title,
          comment: comment.body,
          requestUrl: `${this.publicUrl}/requests/${comment.request.id}`,
          preferencesUrl: `${this.publicUrl}/preferences`,
        }),
      });
      await this.prisma.outboxEmail.updateMany({
        where,
        data: { sentAt: new Date() },
      });
    } catch (error) {
      // Not the whole error: the answer of a mail server names the address.
      const { code, responseCode } = error as Record<string, unknown>;
      this.logger.warn(
        `Email for comment ${commentId}: try ${attempts} of ${TRIES} failed (${[code, responseCode].filter(Boolean).join(' ') || 'no code'})`,
      );
    }
  }
}

interface Row {
  commentId: string;
  attempts: number;
}
