import type { NestExpressApplication } from '@nestjs/platform-express';
import type { JWTPayload } from 'jose';
import { PrismaService } from '../src/database/prisma.service.js';
import { createTestApp } from './support/app.js';
import { addRequest, emptyBoard, waitForBlocked } from './support/board.js';
import { clientOf } from './support/client.js';
import { admin, alice, bob } from './support/issuer.js';

const nowhere = '99999999-0000-4000-8000-000000000001';

describe('comments', () => {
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
  });
  afterAll(async () => {
    await prisma.request.deleteMany();
    await prisma.user.deleteMany();
    await app.close();
  });

  const list = async (person: JWTPayload = alice) =>
    (await send('get', `/api/requests/${requestId}/comments`, person)).body;
  const post = (body: object, person: JWTPayload = alice) =>
    send('post', `/api/requests/${requestId}/comments`, person, body);
  const commentOf = async (person: JWTPayload, body = 'A comment') =>
    (await post({ body }, person)).body.id as string;

  it('takes the author from the token, and lists the oldest first', async () => {
    expect(await list()).toEqual([]);
    const first = await post({ body: '  First  ' });
    expect(first.status).toBe(201);
    expect(first.body).toEqual({
      id: expect.any(String),
      body: 'First',
      author: { id: alice.sub, displayName: alice.name },
      status: 'visible',
      createdAt: expect.any(String),
      edited: false,
    });
    const second = await post({ body: 'Second' }, bob);
    // Written last, and older than the others.
    await prisma.comment.create({
      data: {
        requestId,
        body: 'Of somebody who left',
        createdAt: new Date('2026-01-01'),
        updatedAt: new Date('2026-01-01'),
      },
    });
    const comments = await list(bob);
    expect(comments).toEqual([
      expect.objectContaining({ body: 'Of somebody who left', author: null }),
      first.body,
      second.body,
    ]);
  });

  it('lists only the visible comments of this request', async () => {
    await addRequest(prisma, {
      title: 'Another request',
      comments: ['visible'],
    });
    await prisma.comment.create({
      data: { requestId, body: 'Waits', status: 'pending', authorId: bob.sub },
    });
    expect(await list(alice)).toEqual([]);
  });

  it.each([
    { body: '' },
    { body: '   ' },
    { body: 'a'.repeat(601) },
    { body: null },
    { body: 1 },
    {},
    { body: 'Good', authorId: bob.sub },
    { body: 'Good', status: 'visible' },
  ])('refuses %j, for a new comment and for an edit', async (body) => {
    const id = await commentOf(alice);
    for (const { status, body: problem } of [
      await post(body),
      await send('patch', `/api/comments/${id}`, alice, body),
    ]) {
      expect([status, problem.code]).toEqual([400, 'validation_failed']);
      expect(problem.errors).toHaveLength(1);
    }
    expect(await list()).toHaveLength(1);
  });

  it('accepts one and 600 characters', async () => {
    for (const body of ['a', '😀'.repeat(600)]) {
      expect((await post({ body })).body.body).toBe(body);
    }
  });

  it('lets the author edit, and says so', async () => {
    const id = await commentOf(alice);
    const { status, body } = await send('patch', `/api/comments/${id}`, alice, {
      body: ' Better ',
    });
    expect(status).toBe(200);
    expect(body).toMatchObject({ id, body: 'Better', edited: true });
    expect(await list()).toEqual([body]);
  });

  it.each([
    ['another user', bob],
    ['an admin', admin],
  ])('answers 403 to an edit by %s', async (_name, person) => {
    const id = await commentOf(alice);
    const response = await send('patch', `/api/comments/${id}`, person, {
      body: 'Changed',
    });
    expect([response.status, response.body.code]).toEqual([403, 'forbidden']);
    expect(await list()).toMatchObject([{ body: 'A comment', edited: false }]);
  });

  it.each([
    ['the author', alice, 204, 0],
    ['an admin', admin, 204, 0],
    ['another user', bob, 403, 1],
  ])('answers a delete by %s', async (_name, person, status, left) => {
    const id = await commentOf(alice);
    const response = await send('delete', `/api/comments/${id}`, person);
    expect(response.status).toBe(status);
    expect(await list()).toHaveLength(left);
  });

  it('answers 403 to everybody but the admin when the author was deleted', async () => {
    const { id } = await prisma.comment.create({
      data: { requestId, body: 'Of nobody' },
    });
    expect(
      (await send('patch', `/api/comments/${id}`, alice, { body: 'x' })).status,
    ).toBe(403);
    expect((await send('delete', `/api/comments/${id}`, alice)).status).toBe(
      403,
    );
    expect((await send('delete', `/api/comments/${id}`, admin)).status).toBe(
      204,
    );
  });

  it('changes the count in the list and on the request', async () => {
    const counts = async () => [
      (await send('get', '/api/requests', bob)).body.items[0].commentCount,
      (await send('get', `/api/requests/${requestId}`, bob)).body.commentCount,
    ];
    const id = await commentOf(alice);
    await commentOf(bob);
    expect(await counts()).toEqual([2, 2]);
    await send('delete', `/api/comments/${id}`, alice);
    expect(await counts()).toEqual([1, 1]);
  });

  it('answers 404 when the request is deleted at the same moment', async () => {
    const id = await addRequest(prisma, { title: 'Soon it is gone' });
    let answer: ReturnType<typeof send> | undefined;
    // The delete is done, but not yet visible for others: they still see the request.
    await prisma.$transaction(async (transaction) => {
      await transaction.request.delete({ where: { id } });
      answer = send('post', `/api/requests/${id}/comments`, bob, {
        body: 'Too late',
      });
      await waitForBlocked(transaction, 1);
    });
    const { status, body } = await answer!;
    expect([status, body.code]).toEqual([404, 'not_found']);
  });

  it('answers 404 for a request or a comment that does not exist', async () => {
    for (const id of [nowhere, 'x']) {
      const answers = [
        await send('get', `/api/requests/${id}/comments`, alice),
        await send('post', `/api/requests/${id}/comments`, alice, {
          body: 'Hello',
        }),
        await send('patch', `/api/comments/${id}`, admin, { body: 'Hello' }),
        await send('delete', `/api/comments/${id}`, admin),
      ];
      for (const { status, body } of answers) {
        expect([status, body.code]).toEqual([404, 'not_found']);
      }
    }
  });
});
