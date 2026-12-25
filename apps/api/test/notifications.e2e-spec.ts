import { inspect } from 'node:util';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { JWTPayload } from 'jose';
import { PrismaService } from '../src/database/prisma.service.js';
import { IdentityAdmin } from '../src/modules/identity/index.js';
import {
  type Mail,
  Mailer,
  MailWorker,
  NotificationsService,
} from '../src/modules/notifications/index.js';
import { createTestApp } from './support/app.js';
import { addRequest, emptyBoard, waitForBlocked } from './support/board.js';
import { clientOf } from './support/client.js';
import { admin, alice, bob } from './support/issuer.js';

describe('the email about a new comment', () => {
  let app: NestExpressApplication;
  let secondApp: NestExpressApplication;
  let prisma: PrismaService;
  let send: ReturnType<typeof clientOf>;
  let requestId: string;
  /** Stands in for the mail server. Both copies of the API use it. */
  const deliver = vi.fn<(mail: Mail) => Promise<void>>();

  const start = () =>
    createTestApp({
      override: (builder) =>
        builder
          .overrideProvider(Mailer)
          .useValue({ send: deliver })
          .overrideProvider(IdentityAdmin)
          .useValue({ deleteUser: async () => undefined }),
    });

  beforeAll(async () => {
    app = await start();
    secondApp = await start();
    prisma = app.get(PrismaService);
    send = clientOf(app);
  });
  beforeEach(async () => {
    await emptyBoard(prisma);
    vi.restoreAllMocks();
    deliver.mockReset().mockResolvedValue();
    requestId = await addRequest(prisma, { title: 'Dark mode' });
  });
  afterAll(async () => {
    await emptyBoard(prisma);
    await prisma.user.deleteMany();
    await app.close();
    await secondApp.close();
  });

  /** Everything that is due now. */
  const work = (which = app) => which.get(MailWorker).run();
  const post = async (person: JWTPayload, body = 'Me too') => {
    const answer = await send(
      'post',
      `/api/requests/${requestId}/comments`,
      person,
      { body },
    );
    expect(answer.status).toBe(201);
    return answer.body.id as string;
  };
  const mails = () => deliver.mock.calls.map(([mail]) => mail);
  /** As if all waiting times were over. */
  const letTimePass = () =>
    prisma.outboxEmail.updateMany({ data: { nextTryAt: new Date(0) } });
  const requireApproval = (on: boolean) =>
    send('patch', '/api/admin/settings', admin, {
      'comments.requireApproval': on,
    });

  it('goes once to the author of the request', async () => {
    await post(bob, 'Me too,\nand soon.');
    await work();
    expect(mails()).toHaveLength(1);
    const [mail] = mails();
    expect(mail.to).toBe(alice.email);
    expect(mail.subject).toBe('New comment on “Dark mode”');
    expect(mail.text).toContain('Bob Miller');
    expect(mail.text).toContain('> Me too,\n> and soon.');
    expect(mail.text).toContain(`http://board.test/requests/${requestId}`);
    expect(mail.text).toContain('http://board.test/preferences');

    await letTimePass();
    await work();
    expect(mails()).toHaveLength(1);
  });

  it('goes once for each comment', async () => {
    await post(bob, 'First');
    await post(admin, 'Second');
    await work();
    expect(mails().map(({ text }) => /> (.*)/.exec(text)?.[1])).toEqual([
      'First',
      'Second',
    ]);
    expect(new Set(mails().map(({ id }) => id)).size).toBe(2);
  });

  it('is not sent for my own comment', async () => {
    await post(alice);
    await work();
    expect(mails()).toEqual([]);
    expect(await prisma.outboxEmail.count()).toBe(0);
  });

  it('is not sent when the request has no author any more', async () => {
    await prisma.request.updateMany({ data: { authorId: null } });
    await post(bob);
    await work();
    expect(mails()).toEqual([]);
  });

  it.each([
    ['the author has switched it off', true, false, 0],
    ['the company has, and the author has chosen nothing', false, null, 0],
    ['the company has, and the author wants it', false, true, 1],
  ])('when %s', async (_name, ofApp, own, count) => {
    const key = 'notifications.emailOnComment';
    await send('patch', '/api/admin/settings', admin, { [key]: ofApp });
    await send('patch', '/api/me/settings', alice, { [key]: own });
    // What the commenter has chosen does not matter.
    await send('patch', '/api/me/settings', bob, { [key]: count === 0 });
    await post(bob);
    await work();
    expect(mails()).toHaveLength(count);
  });

  // Another connection would not see this change, and would have to wait for a free one.
  it('reads the preference on the connection of the comment', async () => {
    const id = await post(alice);
    await prisma.comment.update({ where: { id }, data: { authorId: bob.sub } });
    const key = 'notifications.emailOnComment';
    await prisma.$transaction(async (transaction) => {
      await transaction.userSetting.create({
        data: { userId: alice.sub, key, value: false },
      });
      await app.get(NotificationsService).commentAppeared(transaction, id);
    });
    expect(await prisma.outboxEmail.count()).toBe(0);
  });

  it('speaks the language of its reader', async () => {
    await send('patch', '/api/me/settings', alice, { 'ui.language': 'ar' });
    await post(bob);
    await work();
    expect(mails()[0].subject).toBe('تعليق جديد على طلبك «Dark mode»');
    expect(mails()[0].text).toContain('Bob Miller');
  });

  it('is written together with the comment, or not at all', async () => {
    await prisma.$executeRaw`ALTER TABLE outbox RENAME TO outbox_away`;
    try {
      const { status } = await send(
        'post',
        `/api/requests/${requestId}/comments`,
        bob,
        { body: 'Lost' },
      );
      expect(status).toBe(500);
      expect(await prisma.comment.count()).toBe(0);
    } finally {
      await prisma.$executeRaw`ALTER TABLE outbox_away RENAME TO outbox`;
    }
  });

  describe('with approval', () => {
    beforeEach(() => requireApproval(true));
    const approve = async (id: string) => {
      const { status } = await send(
        'post',
        `/api/admin/comments/${id}/approve`,
        admin,
      );
      expect(status).toBe(200);
    };
    const edit = (id: string, body: string) =>
      send('patch', `/api/comments/${id}`, bob, { body });

    it('waits until an admin has approved the comment', async () => {
      const id = await post(bob);
      await work();
      expect(mails()).toEqual([]);
      // Not even noted: the preference counts at the moment of the approval.
      expect(await prisma.outboxEmail.count()).toBe(0);
      await approve(id);
      await approve(id);
      await work();
      expect(mails()).toHaveLength(1);
    });

    it('goes once, also when the comment is changed and approved again', async () => {
      const id = await post(bob);
      await approve(id);
      await work();
      await edit(id, 'Better');
      await approve(id);
      await letTimePass();
      await work();
      expect(mails()).toHaveLength(1);
    });

    it('never holds a text that waits for approval', async () => {
      const id = await post(bob, 'Harmless');
      await approve(id);
      await edit(id, 'Not harmless');
      await work();
      expect(mails()).toEqual([]);
      await approve(id);
      await work();
      expect(mails()).toHaveLength(1);
      expect(mails()[0].text).toContain('> Not harmless');
    });

    it('is not sent when the comment changes just before the sending', async () => {
      const id = await post(bob, 'Harmless');
      await approve(id);
      const worker = app.get(MailWorker) as unknown as {
        take(): Promise<unknown>;
      };
      const take = worker.take.bind(worker);
      vi.spyOn(worker, 'take').mockImplementationOnce(async () => {
        const row = await take();
        await edit(id, 'Not harmless');
        return row;
      });
      await work();
      expect(mails()).toEqual([]);
    });

    it('goes also when the writer has deleted the account meanwhile', async () => {
      const id = await post(bob);
      expect((await send('delete', '/api/me', bob)).status).toBe(204);
      await approve(id);
      await work();
      expect(mails()).toHaveLength(1);
      expect(mails()[0].text).toContain('Deleted user commented');
    });

    it('goes out when an edit makes the comment visible', async () => {
      const id = await post(bob);
      await requireApproval(false);
      await edit(id, 'Now');
      await work();
      expect(mails()).toHaveLength(1);
    });
  });

  it('is not sent for an edit of a visible comment', async () => {
    const id = await post(bob);
    await prisma.outboxEmail.deleteMany();
    await send('patch', `/api/comments/${id}`, bob, { body: 'Better' });
    await work();
    expect(mails()).toEqual([]);
  });

  it('is not sent for a comment that was deleted meanwhile', async () => {
    const id = await post(bob);
    await send('delete', `/api/comments/${id}`, bob);
    await work();
    expect(mails()).toEqual([]);
  });

  it('tries again after a failure, later each time, five times in all', async () => {
    deliver.mockRejectedValue(new Error('the server is away'));
    const id = await post(bob);
    const waits: number[] = [];
    for (let attempt = 1; attempt <= 6; attempt++) {
      const before = Date.now();
      await work();
      const { nextTryAt, sentAt } = await prisma.outboxEmail.findUniqueOrThrow({
        where: { commentId: id },
      });
      expect(sentAt).toBeNull();
      if (attempt <= 5) waits.push(nextTryAt.getTime() - before);
      // Not due yet.
      await work();
      expect(deliver).toHaveBeenCalledTimes(Math.min(attempt, 5));
      await letTimePass();
    }
    for (const [index, wait] of waits.entries()) {
      expect(wait).toBeGreaterThan((waits[index - 1] ?? 30_000) * 1.5);
    }
  });

  it('says in the log why it failed, but never the address', async () => {
    const log = (['error', 'warn', 'log', 'debug'] as const).map((level) =>
      vi.spyOn(Logger.prototype, level),
    );
    const answer = `550 5.1.1 <${alice.email}>: no such mailbox`;
    deliver.mockRejectedValue(
      Object.assign(new Error(answer), {
        code: 'EENVELOPE',
        responseCode: 550,
        response: answer,
      }),
    );
    const id = await post(bob);
    await work();
    const text = inspect(
      log.flatMap(({ mock }) => mock.calls),
      { depth: 9 },
    );
    expect(text).toContain(`comment ${id}: try 1 of 5 failed (EENVELOPE 550)`);
    expect(text).not.toContain(alice.email);
  });

  it('is sent once when a later try works', async () => {
    deliver.mockRejectedValueOnce(new Error('the server is away'));
    await post(bob);
    await work();
    await letTimePass();
    await work();
    await letTimePass();
    await work();
    expect(deliver).toHaveBeenCalledTimes(2);
  });

  it('does not wait for one that fails', async () => {
    deliver.mockRejectedValueOnce(new Error('no such mailbox'));
    await post(bob, 'First');
    await post(bob, 'Second');
    await work();
    expect(deliver).toHaveBeenCalledTimes(2);
  });

  it('is never sent by two workers', async () => {
    for (let count = 0; count < 12; count++) await post(bob, `Number ${count}`);
    // Slow, so that both are in the middle of it.
    deliver.mockImplementation(
      () => new Promise((resolve) => setTimeout(resolve, 20)),
    );
    await Promise.all([work(app), work(secondApp)]);
    const ids = mails().map(({ id }) => id);
    expect(ids).toHaveLength(12);
    expect(new Set(ids).size).toBe(12);
  });

  it('does not wait for a row that another worker has just locked', async () => {
    const id = await post(bob, 'First');
    await post(bob, 'Second');
    await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT 1 FROM outbox WHERE comment_id = ${id}::uuid FOR UPDATE`;
      await work();
    });
    expect(mails().map(({ text }) => text.includes('> Second'))).toEqual([
      true,
    ]);
  });

  it('does not stop a delete while it is being sent', async () => {
    const id = await post(bob);
    let status = 0;
    deliver.mockImplementation(async () => {
      ({ status } = await send('delete', `/api/comments/${id}`, bob));
    });
    await work();
    expect(status).toBe(204);
  });

  it('does not break a comment while the author of the request leaves', async () => {
    let answer: ReturnType<typeof send> | undefined;
    await prisma.$transaction(async (transaction) => {
      await transaction.user.delete({ where: { id: alice.sub } });
      answer = send('post', `/api/requests/${requestId}/comments`, bob, {
        body: 'Me too',
      });
      await waitForBlocked(transaction, 1);
    });
    expect((await answer!).status).toBe(201);
    await work();
    expect(mails()).toEqual([]);
  });

  it('goes when its reader deletes the account', async () => {
    await post(bob);
    expect((await send('delete', '/api/me', alice)).status).toBe(204);
    await work();
    expect(mails()).toEqual([]);
    expect(await prisma.outboxEmail.count()).toBe(0);
  });

  it('looks for work by itself once it is started, and stops with the app', async () => {
    const own = await start();
    const worker = own.get(MailWorker);
    await post(bob);
    worker.start();
    await vi.waitFor(() => expect(mails()).toHaveLength(1));
    // The round that `start` began. While it still runs, "run" below would begin no new one.
    await worker.run();
    let release = () => {};
    deliver.mockImplementation(
      () => new Promise((resolve) => (release = resolve)),
    );
    await post(bob);
    void worker.run();
    await vi.waitFor(() => expect(mails()).toHaveLength(2));
    let closed = false;
    const closing = own.close().then(() => (closed = true));
    await new Promise((resolve) => setTimeout(resolve, 100));
    // The mail that is on its way is noted as sent first.
    expect(closed).toBe(false);
    release();
    await closing;
    expect(await prisma.outboxEmail.count({ where: { sentAt: null } })).toBe(0);
  });
});
