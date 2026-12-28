import type { NestExpressApplication } from '@nestjs/platform-express';
import type { JWTPayload } from 'jose';
import { PrismaService } from '../src/database/prisma.service.js';
import { createTestApp } from './support/app.js';
import { addRequest, emptyBoard, waitForBlocked } from './support/board.js';
import { clientOf } from './support/client.js';
import { admin, alice, bob } from './support/issuer.js';

const nowhere = '99999999-0000-4000-8000-000000000001';

describe('approval of comments', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let send: ReturnType<typeof clientOf>;
  let requestId: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    send = clientOf(app);
  });
  beforeEach(async () => {
    await emptyBoard(prisma);
    requestId = await addRequest(prisma, { title: 'Talk about me' });
    await requireApproval(true);
  });
  afterAll(async () => {
    await emptyBoard(prisma);
    await prisma.user.deleteMany();
    await app.close();
  });

  const requireApproval = async (on: boolean) => {
    const { status } = await send('patch', '/api/admin/settings', admin, {
      'comments.requireApproval': on,
    });
    expect(status).toBe(200);
  };
  const post = async (person: JWTPayload, body = 'Is this fine?') =>
    (
      await send('post', `/api/requests/${requestId}/comments`, person, {
        body,
      })
    ).body;
  const list = async (person: JWTPayload) =>
    (await send('get', `/api/requests/${requestId}/comments`, person)).body
      .items;
  const queue = async () =>
    (await send('get', '/api/admin/comments?status=pending', admin)).body;
  const approve = (id: string, body?: object, person: JWTPayload = admin) =>
    send('post', `/api/admin/comments/${id}/approve`, person, body);
  const counts = async (person: JWTPayload) => [
    (await send('get', '/api/requests', person)).body.items[0].commentCount,
    (await send('get', `/api/requests/${requestId}`, person)).body.commentCount,
  ];

  it('shows a new comment only to its author and to admins', async () => {
    // Alice wrote the request, and does not get the comment of bob either.
    const comment = await post(bob);
    expect(comment).toMatchObject({ status: 'pending', edited: false });
    expect(await list(alice)).toEqual([]);
    expect(await list(bob)).toEqual([comment]);
    expect(await list(admin)).toEqual([comment]);
    for (const person of [alice, bob, admin]) {
      expect(await counts(person)).toEqual([0, 0]);
    }
  });

  it('publishes a comment of an admin at once', async () => {
    const comment = await post(admin);
    expect(comment.status).toBe('visible');
    expect(await list(alice)).toEqual([comment]);
    expect(await queue()).toEqual([]);
  });

  it('publishes at once when the setting is off', async () => {
    await requireApproval(false);
    const comment = await post(bob);
    expect(comment.status).toBe('visible');
    expect(await list(alice)).toEqual([comment]);
    expect(await counts(alice)).toEqual([1, 1]);
  });

  it('keeps what waits when the setting is switched off', async () => {
    const { id } = await post(bob);
    await requireApproval(false);
    expect(await list(alice)).toEqual([]);
    expect(await queue()).toMatchObject([{ id }]);
  });

  it('takes an approved comment back when its author changes it', async () => {
    const { id } = await post(bob);
    await approve(id);
    const { body } = await send('patch', `/api/comments/${id}`, bob, {
      body: 'Something else',
    });
    expect(body).toMatchObject({ status: 'pending', edited: true });
    expect(await list(alice)).toEqual([]);
    expect(await counts(alice)).toEqual([0, 0]);
  });

  it('keeps an edit of an admin, and any edit while the setting is off, visible', async () => {
    const ofAdmin = await post(admin);
    const ofBob = await post(bob);
    const edit = async (id: string, person: JWTPayload) =>
      (await send('patch', `/api/comments/${id}`, person, { body: 'New' })).body
        .status;
    expect(await edit(ofAdmin.id, admin)).toBe('visible');
    await requireApproval(false);
    expect(await edit(ofBob.id, bob)).toBe('visible');
  });

  it('lists the queue with the request, the oldest first', async () => {
    const other = await addRequest(prisma, {
      title: 'Another request',
      author: null,
      comments: ['visible', 'pending'],
    });
    await prisma.comment.updateMany({
      where: { requestId: other, status: 'pending' },
      data: { createdAt: new Date('2026-01-01') },
    });
    const { id } = await post(bob);
    expect(await queue()).toEqual([
      expect.objectContaining({
        body: 'A comment',
        author: null,
        request: { id: other, title: 'Another request' },
      }),
      {
        id,
        body: 'Is this fine?',
        status: 'pending',
        author: { id: bob.sub, displayName: bob.name },
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
        edited: false,
        request: { id: requestId, title: 'Talk about me' },
      },
    ]);
    const { body } = await send('get', '/api/admin/comments', admin);
    expect(body).toEqual(await queue());
  });

  it.each(['visible', '', 'all'])('knows no list "%s"', async (status) => {
    const answer = await send(
      'get',
      `/api/admin/comments?status=${status}`,
      admin,
    );
    expect([answer.status, answer.body.code]).toEqual([
      400,
      'validation_failed',
    ]);
  });

  it('approves, without marking the comment as edited', async () => {
    const comment = await post(bob);
    const [{ updatedAt }] = await queue();
    const { status, body } = await approve(comment.id, { updatedAt });
    expect(status).toBe(200);
    expect(body).toEqual({ ...comment, status: 'visible' });
    expect(await list(alice)).toEqual([body]);
    expect(await counts(alice)).toEqual([1, 1]);
    expect(await queue()).toEqual([]);
  });

  it('keeps the mark of a comment that was edited before', async () => {
    const { id } = await post(bob);
    await send('patch', `/api/comments/${id}`, bob, { body: 'Better' });
    expect((await approve(id)).body).toMatchObject({
      body: 'Better',
      edited: true,
    });
  });

  it('does not approve a text that the admin has not seen', async () => {
    const { id } = await post(bob);
    const [{ updatedAt }] = await queue();
    await send('patch', `/api/comments/${id}`, bob, { body: 'Now it is bad' });
    const { status, body } = await approve(id, { updatedAt });
    expect([status, body.code]).toEqual([409, 'comment_changed']);
    expect(await list(alice)).toEqual([]);
    const [again] = await queue();
    expect(again.body).toBe('Now it is bad');
    expect((await approve(id, { updatedAt: again.updatedAt })).status).toBe(
      200,
    );
  });

  it('notices an edit that is being saved at the same moment', async () => {
    const { id } = await post(bob);
    let answer: ReturnType<typeof send> | undefined;
    await prisma.$transaction(async (transaction) => {
      await transaction.comment.update({
        where: { id },
        data: { body: 'Now it is bad' },
      });
      answer = approve(id);
      await waitForBlocked(transaction, 1);
    });
    expect((await answer!).status).toBe(409);
    expect(await list(alice)).toEqual([]);
  });

  it('can approve twice', async () => {
    const { id } = await post(bob);
    const [{ updatedAt }] = await queue();
    const answers = await Promise.all([
      approve(id, { updatedAt }),
      approve(id, { updatedAt }),
    ]);
    expect(answers.map(({ status }) => status)).toEqual([200, 200]);
    expect((await approve(id, { updatedAt })).status).toBe(200);
  });

  it('answers 404 for a comment that is not there', async () => {
    const { id } = await post(bob);
    await send('delete', `/api/comments/${id}`, bob);
    for (const missing of [id, nowhere, 'x']) {
      const { status, body } = await approve(missing);
      expect([status, body.code]).toEqual([404, 'not_found']);
    }
  });

  it('answers 404 when the comment is deleted at the same moment', async () => {
    const { id } = await post(bob);
    let answer: ReturnType<typeof send> | undefined;
    await prisma.$transaction(async (transaction) => {
      await transaction.comment.delete({ where: { id } });
      answer = approve(id);
      await waitForBlocked(transaction, 1);
    });
    expect((await answer!).status).toBe(404);
  });

  it.each([
    { updatedAt: 'yesterday' },
    { updatedAt: 5 },
    { status: 'visible' },
  ])('refuses %j', async (body) => {
    const { id } = await post(bob);
    const answer = await approve(id, body);
    expect([answer.status, answer.body.code]).toEqual([
      400,
      'validation_failed',
    ]);
  });

  it('lets the author and an admin delete what waits', async () => {
    for (const person of [bob, admin]) {
      const { id } = await post(bob);
      const { status } = await send('delete', `/api/comments/${id}`, person);
      expect(status).toBe(204);
    }
    expect(await queue()).toEqual([]);
  });

  it('tells the browser whether an admin looks first', async () => {
    const setting = async () =>
      (await send('get', '/api/bootstrap', bob)).body.settings[
        'comments.requireApproval'
      ];
    expect(await setting()).toBe(true);
    await requireApproval(false);
    expect(await setting()).toBe(false);
  });
});
