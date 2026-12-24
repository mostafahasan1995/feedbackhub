import type { NestExpressApplication } from '@nestjs/platform-express';
import type { JWTPayload } from 'jose';
import { PrismaService } from '../src/database/prisma.service.js';
import { createTestApp } from './support/app.js';
import { addRequest, emptyBoard, statuses } from './support/board.js';
import { clientOf } from './support/client.js';
import { admin, alice, bob } from './support/issuer.js';

const nowhere = '99999999-0000-4000-8000-000000000001';

describe('PATCH /api/admin/requests/:id', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let send: ReturnType<typeof clientOf>;
  let id: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    send = clientOf(app);
  });
  beforeEach(async () => {
    await emptyBoard(prisma);
    id = await addRequest(prisma, {
      title: 'Old, no votes',
      createdAt: new Date('2026-01-01'),
    });
    await addRequest(prisma, {
      title: 'New, with votes',
      votes: [alice.sub, bob.sub],
    });
  });
  afterEach(() => prisma.status.deleteMany({ where: { name: 'Retired' } }));
  afterAll(async () => {
    await prisma.request.deleteMany();
    await prisma.user.deleteMany();
    await app.close();
  });

  const change = (body: object, person: JWTPayload = admin) =>
    send('patch', `/api/admin/requests/${id}`, person, body);
  const titles = async (sort: string) =>
    (await send('get', `/api/requests?sort=${sort}`, bob)).body.items.map(
      ({ title }: { title: string }) => title,
    );

  /** A status that was retired after a request got it. */
  const retiredStatus = async () =>
    (
      await prisma.status.create({
        data: {
          name: 'Retired',
          color: 'teal',
          progress: 60,
          sortOrder: 9,
          isActive: false,
        },
      })
    ).id;

  it('changes the status, and nothing else', async () => {
    const { status, body } = await change({ statusId: statuses.planned });
    expect(status).toBe(200);
    expect(body).toMatchObject({
      id,
      title: 'Old, no votes',
      status: { id: statuses.planned, name: 'Planned', progress: 50 },
      pinned: false,
      author: { id: alice.sub },
    });
    expect((await send('get', `/api/requests/${id}`, admin)).body).toEqual(
      body,
    );
  });

  it('puts a pinned request first in both sorts, until it is unpinned', async () => {
    const last = ['New, with votes', 'Old, no votes'];
    expect([await titles('new'), await titles('top')]).toEqual([last, last]);
    const { body } = await change({ pinned: true });
    expect(body).toMatchObject({ pinned: true, status: { id: statuses.new } });
    const first = last.toReversed();
    expect([await titles('new'), await titles('top')]).toEqual([first, first]);
    await change({ pinned: false });
    expect([await titles('new'), await titles('top')]).toEqual([last, last]);
  });

  it('refuses a retired status, but keeps the one that the request has', async () => {
    const retired = await retiredStatus();
    const { status, body } = await change({ statusId: retired });
    expect([status, body.errors[0].field]).toEqual([400, 'statusId']);

    await prisma.request.update({ where: { id }, data: { statusId: retired } });
    const kept = await change({ statusId: retired, pinned: true });
    expect(kept.body).toMatchObject({
      pinned: true,
      status: { name: 'Retired' },
    });
    await prisma.request.deleteMany();
  });

  it.each([
    ['statusId', nowhere],
    ['statusId', 'planned'],
    ['statusId', null],
    ['pinned', 'yes'],
    ['pinned', 1],
    ['pinned', null],
    ['title', 'Written by the admin'],
    ['categoryId', nowhere],
    ['authorId', admin.sub],
  ])('refuses %s = %j', async (field, value) => {
    const { status, body } = await change({ [field]: value });
    expect([status, body.errors[0].field]).toEqual([400, field]);
  });

  it('answers 403 to the author, and changes nothing', async () => {
    const { status, body } = await change(
      { pinned: true, statusId: statuses.done },
      alice,
    );
    expect([status, body.code]).toEqual([403, 'forbidden']);
    expect(
      await prisma.request.findUniqueOrThrow({ where: { id } }),
    ).toMatchObject({
      pinned: false,
      statusId: statuses.new,
    });
  });

  it('answers 404 for a request that does not exist', async () => {
    for (id of [nowhere, 'x']) {
      const { status, body } = await change({ pinned: true });
      expect([status, body.code]).toEqual([404, 'not_found']);
    }
  });
});
