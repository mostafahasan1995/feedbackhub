import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import type { Env } from '../../config/env.js';

export interface Mail {
  /** The same at every try, so a mailbox can notice a double. */
  id: string;
  /** One address. */
  to: string;
  subject: string;
  /** Plain text. There is no HTML part, so nothing that a user wrote can become one. */
  text: string;
}

/** For one mail. Shorter than the 10 seconds that a container has to stop. */
const PATIENCE = 8000;

/** Sends one mail over SMTP, or fails. */
@Injectable()
export class Mailer {
  private readonly transport;
  private readonly from: string;
  private readonly host: string;

  constructor(config: ConfigService<Env, true>) {
    this.from = config.get('MAIL_FROM', { infer: true });
    this.host = new URL(config.get('PUBLIC_URL', { infer: true })).hostname;
    this.transport = createTransport({
      host: config.get('SMTP_HOST', { infer: true }),
      port: config.get('SMTP_PORT', { infer: true }),
    });
  }

  async send({ id, to, subject, text }: Mail): Promise<void> {
    await this.transport.sendMail({
      from: this.from,
      // As an object: a text could hold a list of addresses.
      to: { name: '', address: to },
      subject,
      text,
      messageId: `<${id}@${this.host}>`,
      headers: { 'Auto-Submitted': 'auto-generated' },
      signal: AbortSignal.timeout(PATIENCE),
    });
  }
}
