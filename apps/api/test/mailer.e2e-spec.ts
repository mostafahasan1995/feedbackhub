import { type AddressInfo, createServer, type Socket } from 'node:net';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../src/config/env.js';
import { Mailer } from '../src/modules/notifications/index.js';

/** A small mail server: it takes every mail, or says nothing at all. */
describe('the mailer', () => {
  const taken: { from: string; to: string[]; data: string }[] = [];
  const sockets = new Set<Socket>();
  let silent = false;
  let mailer: Mailer;

  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => undefined);
    if (silent) return;
    let mail = { from: '', to: [] as string[], data: '' };
    let inData = false;
    let rest = '';
    socket.write('220 test\r\n');
    socket.on('data', (chunk) => {
      rest += chunk.toString();
      let end: number;
      while ((end = rest.indexOf('\r\n')) >= 0) {
        const line = rest.slice(0, end);
        rest = rest.slice(end + 2);
        if (inData) {
          if (line !== '.') mail.data += `${line}\n`;
          else {
            inData = false;
            taken.push(mail);
            mail = { from: '', to: [], data: '' };
            socket.write('250 ok\r\n');
          }
        } else if (/^MAIL/i.test(line)) {
          mail.from = line;
          socket.write('250 ok\r\n');
        } else if (/^RCPT/i.test(line)) {
          mail.to.push(line);
          socket.write('250 ok\r\n');
        } else if (/^DATA/i.test(line)) {
          inData = true;
          socket.write('354 go\r\n');
        } else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n');
        else socket.write('250 test\r\n');
      }
    });
  });

  beforeAll(async () => {
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const env: Partial<Env> = {
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: (server.address() as AddressInfo).port,
      MAIL_FROM: 'FeedbackHub <no-reply@board.test>',
      PUBLIC_URL: 'http://board.test',
    };
    mailer = new Mailer({
      get: (key: keyof Env) => env[key],
    } as unknown as ConfigService<Env, true>);
  });
  beforeEach(() => {
    taken.length = 0;
    silent = false;
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(() => {
    for (const socket of sockets) socket.destroy();
    server.close();
  });

  const mail = {
    id: 'c1',
    to: 'alice@example.com',
    subject: 'New comment',
    text: 'Hello <b>you</b>',
  };

  it('sends plain text only', async () => {
    await mailer.send(mail);
    const [{ from, to, data }] = taken;
    expect(from).toContain('<no-reply@board.test>');
    expect(to).toEqual(['RCPT TO:<alice@example.com>']);
    expect(data).toMatch(/^From: FeedbackHub <no-reply@board\.test>$/m);
    expect(data).toMatch(/^Content-Type: text\/plain; charset=utf-8$/im);
    expect(data).not.toMatch(/multipart|text\/html/i);
    expect(data).toContain('Hello <b>you</b>');
    // The same id at every try, so a mailbox can drop a double.
    expect(data).toMatch(/^Message-ID: <c1@board\.test>$/im);
    // No automatic answers, please.
    expect(data).toMatch(/^Auto-Submitted: auto-generated$/im);
  });

  it('does not let a title write into the head of the mail', async () => {
    await mailer.send({ ...mail, subject: 'Hi\r\nBcc: eve@example.com' });
    const [{ to, data }] = taken;
    expect(to).toHaveLength(1);
    expect(data).not.toMatch(/^Bcc:/im);
  });

  it.each([
    'alice@example.com, eve@example.com',
    'alice@example.com\r\nRCPT TO:<eve@example.com>',
  ])('never sends to a second address: %j', async (to) => {
    await mailer.send({ ...mail, to }).catch(() => undefined);
    expect(taken.flatMap((one) => one.to).join()).not.toContain('RCPT TO:<eve');
  });

  it('gives up on a server that says nothing', async () => {
    silent = true;
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    const patience = vi
      .spyOn(AbortSignal, 'timeout')
      .mockImplementation(() => timeout(100));
    await expect(mailer.send(mail)).rejects.toThrow();
    // A container has 10 seconds to stop, and the app waits for the mail that is on its way.
    expect(patience.mock.calls[0][0]).toBeLessThan(10_000);
  });
});
