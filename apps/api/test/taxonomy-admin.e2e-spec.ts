import type { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaService } from '../src/database/prisma.service.js';
import { createTestApp } from './support/app.js';
import {
  addRequest,
  categories,
  emptyBoard,
  resetTaxonomy,
  statuses,
  waitForBlocked,
} from './support/board.js';
import { clientOf } from './support/client.js';
import { admin, alice } from './support/issuer.js';

const nowhere = '99999999-0000-4000-8000-000000000001';

interface Item {
  id: string;
  name: string;
  nameAr: string | null;
  isActive: boolean;
  isDefault?: boolean;
  requestCount: number;
}

describe('categories and statuses', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let send: ReturnType<typeof clientOf>;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    send = clientOf(app);
  });
  beforeEach(async () => {
    await emptyBoard(prisma);
    await resetTaxonomy(prisma);
  });
  afterAll(async () => {
    await emptyBoard(prisma);
    await resetTaxonomy(prisma);
    await prisma.user.deleteMany();
    await app.close();
  });

  const list = async (kind: string): Promise<Item[]> =>
    (await send('get', `/api/admin/${kind}`, admin)).body;
  const names = async (kind: string) =>
    (await list(kind)).map(({ name }) => name);
  const bootstrap = async () =>
    (await send('get', '/api/bootstrap', alice)).body;
  const add = (kind: string, body: object) =>
    send('post', `/api/admin/${kind}`, admin, body);
  const patch = (kind: string, id: string, body: object) =>
    send('patch', `/api/admin/${kind}/${id}`, admin, body);
  const remove = (kind: string, id: string) =>
    send('delete', `/api/admin/${kind}/${id}`, admin);
  const submit = (categoryId: string) =>
    send('post', '/api/requests', alice, {
      title: 'A new request',
      description: 'Long enough for the check of the API.',
      categoryId,
    });
  const defaultsNow = async () =>
    (await list('statuses')).filter(({ isDefault }) => isDefault);

  describe.each([
    ['categories', categories.bug, {}],
    ['statuses', statuses.planned, { color: 'teal', progress: 30 }],
  ] as const)('%s', (kind, used, extra) => {
    const field = kind === 'categories' ? 'category' : 'status';

    it('lists all of them in their order, with the number of requests', async () => {
      await addRequest(prisma, { title: 'Request one', [field]: used });
      await addRequest(prisma, { title: 'Request two', [field]: used });
      await patch(kind, used, { isActive: false });
      const items = await list(kind);
      const start = await bootstrap();
      expect(items.find(({ id }) => id === used)).toMatchObject({
        isActive: false,
        requestCount: 2,
      });
      expect(items.length).toBe(start[kind].length + 1);
      expect(
        items.filter(({ isActive }) => isActive).map(({ id }) => id),
      ).toEqual(start[kind].map(({ id }: Item) => id));
    });

    it('adds one at the end', async () => {
      const { status, body } = await add(kind, { name: ' Fresh ', ...extra });
      expect(status).toBe(201);
      expect(body).toMatchObject({
        name: 'Fresh',
        isActive: true,
        requestCount: 0,
        ...extra,
      });
      expect((await list(kind)).at(-1)).toEqual(body);
      expect((await bootstrap())[kind].at(-1).name).toBe('Fresh');
    });

    it.each(['{{name}}', '<b>', 'x'.repeat(24), '😀'.repeat(24), '%'])(
      'takes the name "%s" as it is',
      async (name) => {
        const { status, body } = await patch(kind, used, { name });
        expect([status, body.name]).toEqual([200, name]);
        expect((await names(kind)).includes(name)).toBe(true);
      },
    );

    it.each<[string, unknown]>([
      ['name', ''],
      ['name', '   '],
      ['name', 'x'.repeat(25)],
      ['name', null],
      ['name', 7],
      ['isActive', 'no'],
      ['isActive', null],
      ['sortOrder', 1],
      ['id', nowhere],
    ])('refuses %s = %j', async (key, value) => {
      const before = await list(kind);
      const changed = await patch(kind, used, { [key]: value });
      expect([changed.status, changed.body.errors[0].field]).toEqual([
        400,
        key,
      ]);
      const added = await add(kind, {
        name: 'New one',
        ...extra,
        [key]: value,
      });
      expect([added.status, added.body.errors[0].field]).toEqual([400, key]);
      expect(await list(kind)).toEqual(before);
    });

    it('refuses a name that is there already, whatever its capitals are', async () => {
      const [first, second] = await list(kind);
      await patch(kind, second.id, { isActive: false });
      for (const name of [second.name, ` ${second.name.toUpperCase()} `]) {
        const added = await add(kind, { name, ...extra });
        const renamed = await patch(kind, first.id, { name });
        for (const { status, body } of [added, renamed])
          expect([status, body.code]).toEqual([409, 'name_taken']);
      }
      expect((await names(kind)).at(0)).toBe(first.name);
      // Its own name in other capitals is no duplicate.
      const own = await patch(kind, first.id, {
        name: first.name.toUpperCase(),
      });
      expect(own.status).toBe(200);
    });

    it('refuses a name that only looks the same: other bytes, one text', async () => {
      const [composed, decomposed] = ['NFC', 'NFD'].map((form) =>
        'Caf\u00e9'.normalize(form),
      );
      expect(composed).not.toBe(decomposed);
      expect((await add(kind, { name: composed, ...extra })).status).toBe(201);
      const { status, body } = await add(kind, { name: decomposed, ...extra });
      expect([status, body.code]).toEqual([409, 'name_taken']);
    });

    it('adds one name once, also when two admins do it at the same moment', async () => {
      const answers = await Promise.all(
        ['Twin', 'TWIN', 'twin', 'Twin'].map((name) =>
          add(kind, { name, ...extra }),
        ),
      );
      expect(
        answers.map(({ status }) => status).toSorted((a, b) => a - b),
      ).toEqual([201, 409, 409, 409]);
    });

    describe('the Arabic name', () => {
      const nameAr = async (id: string) =>
        (await list(kind)).find((item) => item.id === id)?.nameAr;

      it('is null when a new one has none', async () => {
        for (const [index, none] of [
          {},
          { nameAr: null },
          { nameAr: '' },
          { nameAr: ' ' },
        ].entries()) {
          const { status, body } = await add(kind, {
            name: `Fresh ${index}`,
            ...none,
            ...extra,
          });
          expect([status, body.nameAr]).toEqual([201, null]);
        }
      });

      it('comes with a new one, and is in every answer', async () => {
        const { status, body } = await add(kind, {
          name: 'Praise',
          nameAr: ' مديح ',
          ...extra,
        });
        expect([status, body.nameAr]).toEqual([201, 'مديح']);
        expect(await nameAr(body.id)).toBe('مديح');
        expect((await bootstrap())[kind].at(-1)).toMatchObject({
          name: 'Praise',
          nameAr: 'مديح',
        });
        const id = await addRequest(prisma, {
          title: 'With an Arabic name',
          [field]: body.id,
        });
        const one = await send('get', `/api/requests/${id}`, alice);
        const all = await send('get', '/api/requests', alice);
        const edited = await send('patch', `/api/requests/${id}`, alice, {
          title: 'Edited request',
        });
        const triaged = await send(
          'patch',
          `/api/admin/requests/${id}`,
          admin,
          {
            pinned: true,
          },
        );
        for (const request of [
          one.body,
          all.body.items[0],
          edited.body,
          triaged.body,
        ])
          expect(request[field]).toMatchObject({
            id: body.id,
            name: 'Praise',
            nameAr: 'مديح',
          });
      });

      it.each([null, '', '  '])('is removed by %j', async (none) => {
        const before = await nameAr(used);
        expect(before).toBeTruthy();
        // Only what is sent changes.
        const renamed = await patch(kind, used, { name: 'Renamed' });
        expect(renamed.body).toMatchObject({ name: 'Renamed', nameAr: before });
        const removed = await patch(kind, used, { nameAr: none });
        expect(removed.status).toBe(200);
        expect(removed.body).toMatchObject({ name: 'Renamed', nameAr: null });
        const id = await addRequest(prisma, {
          title: 'Without one',
          [field]: used,
        });
        const { body } = await send('get', `/api/requests/${id}`, alice);
        expect(body[field].nameAr).toBeNull();
        // Many rows can be without one.
        const [other] = (await list(kind)).filter(({ id }) => id !== used);
        expect((await patch(kind, other.id, { nameAr: none })).status).toBe(
          200,
        );
      });

      it.each([
        'ش'.repeat(24),
        '😀'.repeat(24),
        '{{name}}',
        'constructor',
        '<b>',
      ])('takes "%s" as it is', async (text) => {
        const { status, body } = await patch(kind, used, { nameAr: text });
        expect([status, body.nameAr]).toEqual([200, text]);
      });

      it.each<unknown>([
        'ش'.repeat(25),
        '\u200b',
        'a\0b',
        7,
        false,
        ['مديح'],
        {},
      ])('refuses %j', async (wrong) => {
        const before = await list(kind);
        const changed = await patch(kind, used, { nameAr: wrong });
        const added = await add(kind, {
          name: 'New one',
          nameAr: wrong,
          ...extra,
        });
        for (const { status, body } of [changed, added]) {
          expect([status, body.code]).toEqual([400, 'validation_failed']);
          expect(body.errors[0].field).toBe('nameAr');
        }
        expect(await list(kind)).toEqual(before);
      });

      it('is there once in a list, whatever its capitals and bytes are', async () => {
        const [first, second] = await list(kind);
        await patch(kind, second.id, { nameAr: 'Caf\u00e9', isActive: false });
        for (const nameAr of ['Caf\u00e9', ' CAFE\u0301 ']) {
          const added = await add(kind, { name: 'Fresh', nameAr, ...extra });
          const changed = await patch(kind, first.id, { nameAr });
          for (const { status, body } of [added, changed])
            expect([status, body.code]).toEqual([409, 'name_ar_taken']);
        }
        expect(await nameAr(first.id)).toBe(first.nameAr);
        // Its own one in other capitals is no duplicate, and the other list has its own names.
        const own = await patch(kind, second.id, { nameAr: 'CAF\u00c9' });
        expect(own.status).toBe(200);
        const other =
          kind === 'categories'
            ? add('statuses', {
                name: 'X',
                nameAr: 'Café',
                color: 'teal',
                progress: 1,
              })
            : add('categories', { name: 'X', nameAr: 'Café' });
        expect((await other).status).toBe(201);
      });

      it('may be the same as an English name, also of another row', async () => {
        const [first, second] = await list(kind);
        const changed = await patch(kind, first.id, { nameAr: second.name });
        expect([changed.status, changed.body.nameAr]).toEqual([
          200,
          second.name,
        ]);
        const added = await add(kind, {
          name: 'Fresh',
          nameAr: first.name,
          ...extra,
        });
        expect([added.status, added.body.nameAr]).toEqual([201, first.name]);
      });

      it('is given once, also when several admins do it at the same moment', async () => {
        const [first, second] = await list(kind);
        const answers = await Promise.all([
          ...['One', 'Two', 'Three'].map((name) =>
            add(kind, { name, nameAr: 'توأم', ...extra }),
          ),
          patch(kind, first.id, { nameAr: 'توأم' }),
          patch(kind, second.id, { nameAr: 'توأم' }),
        ]);
        const refused = answers.filter(({ status }) => status === 409);
        expect(refused.map(({ body }) => body.code)).toEqual(
          Array(4).fill('name_ar_taken'),
        );
        const twins = (await list(kind)).filter(
          (item) => item.nameAr === 'توأم',
        );
        expect(twins).toHaveLength(1);
      });

      it('is not for a user to give', async () => {
        const before = await list(kind);
        const added = await send('post', `/api/admin/${kind}`, alice, {
          name: 'Praise',
          nameAr: 'مديح',
          ...extra,
        });
        const changed = await send(
          'patch',
          `/api/admin/${kind}/${used}`,
          alice,
          {
            nameAr: 'مديح',
          },
        );
        expect([added.status, changed.status]).toEqual([403, 403]);
        expect(await list(kind)).toEqual(before);
      });
    });

    it('takes a new order, and only a whole one', async () => {
      const before = (await list(kind)).map(({ id }) => id);
      const order = before.toReversed();
      const put = (ids: unknown) =>
        send('put', `/api/admin/${kind}/order`, admin, { ids });
      const { status, body } = await put(order);
      expect(status).toBe(200);
      expect(body.map(({ id }: Item) => id)).toEqual(order);
      expect((await bootstrap())[kind].map(({ id }: Item) => id)).toEqual(
        order,
      );
      // Somebody else has added or removed one since.
      for (const wrong of [
        before.slice(1),
        [...before, nowhere],
        [...before.slice(1), nowhere],
        [],
      ]) {
        const { status, body } = await put(wrong);
        expect([status, body.code]).toEqual([409, 'list_changed']);
      }
      for (const wrong of [
        undefined,
        'x',
        ['x'],
        [...before.slice(1), before[1]],
      ])
        expect((await put(wrong)).status).toBe(400);
      expect((await list(kind)).map(({ id }) => id)).toEqual(order);
    });

    it('deletes one that no request uses, and says how many use the others', async () => {
      const id = await addRequest(prisma, {
        title: 'Request one',
        [field]: used,
      });
      await addRequest(prisma, { title: 'Request two', [field]: used });
      const refused = await remove(kind, used);
      expect([refused.status, refused.body.code]).toEqual([409, 'in_use']);
      expect(refused.body.detail).toContain('2 requests');
      expect(await prisma.request.count()).toBe(2);
      await prisma.request.delete({ where: { id } });
      expect((await remove(kind, used)).body.detail).toContain('1 request ');
      await prisma.request.deleteMany();
      expect((await remove(kind, used)).status).toBe(204);
      expect((await list(kind)).some(({ id }) => id === used)).toBe(false);
    });

    it.each([nowhere, 'x'])('knows nothing with the id %s', async (id) => {
      expect((await patch(kind, id, { name: 'X' })).status).toBe(404);
      expect((await remove(kind, id)).status).toBe(404);
    });

    it('finds an id in capitals too', async () => {
      const { body } = await add(kind, { name: 'Capitals', ...extra });
      const id = body.id.toUpperCase();
      expect(id).not.toBe(body.id);
      const renamed = await patch(kind, id, { name: 'Small letters' });
      expect(renamed.body).toMatchObject({
        id: body.id,
        name: 'Small letters',
      });
      const ids = (await list(kind)).map(({ id }) => id.toUpperCase());
      const order = `/api/admin/${kind}/order`;
      expect((await send('put', order, admin, { ids })).status).toBe(200);
      const twice = [...ids.slice(1), ids[1].toLowerCase()];
      const refused = await send('put', order, admin, { ids: twice });
      expect(refused.status).toBe(400);
      expect((await remove(kind, id)).status).toBe(204);
    });

    it('never answers 500 when two admins delete and change the same one', async () => {
      for (let round = 0; round < 5; round++) {
        const { body } = await add(kind, { name: `Race ${round}`, ...extra });
        const [gone, changed] = await Promise.all([
          remove(kind, body.id),
          patch(kind, body.id, { name: `Changed ${round}` }),
        ]);
        expect(gone.status).toBe(204);
        expect([200, 404]).toContain(changed.status);
      }
    });

    it('never answers 500 when it is deleted while a request takes it', async () => {
      for (let round = 0; round < 8; round++) {
        const { body } = await add(kind, { name: `Race ${round}`, ...extra });
        const request = await addRequest(prisma, { title: 'Race for it' });
        const [gone, taken] = await Promise.all([
          remove(kind, body.id),
          kind === 'categories'
            ? send('patch', `/api/requests/${request}`, alice, {
                categoryId: body.id,
              })
            : send('patch', `/api/admin/requests/${request}`, admin, {
                statusId: body.id,
              }),
        ]);
        expect([204, 409]).toContain(gone.status);
        expect([200, 400, 409]).toContain(taken.status);
        // Exactly one of the two wins.
        expect(gone.status === 204).toBe(taken.status !== 200);
      }
    });
  });

  it('refuses a submit whose category is deleted at the same moment', async () => {
    let answer: ReturnType<typeof submit> | undefined;
    // The delete is done, but not yet visible for others: the check still finds the category.
    await prisma.$transaction(async (transaction) => {
      await transaction.category.delete({ where: { id: categories.bug } });
      answer = submit(categories.bug);
      await waitForBlocked(transaction, 1);
    });
    const { status, body } = await answer!;
    expect([status, body.code]).toEqual([409, 'choice_deleted']);
    expect(await prisma.request.count()).toBe(0);
  });

  describe('the last category in use', () => {
    const all = Object.values(categories);
    const left = async () =>
      (await list('categories')).filter(({ isActive }) => isActive);
    const retire = (id: string) => patch('categories', id, { isActive: false });

    it('can be neither retired nor deleted, but renamed', async () => {
      for (const id of all.slice(1))
        expect((await retire(id)).status).toBe(200);
      const [last] = all;
      for (const refused of [
        await retire(last),
        await patch('categories', last, { name: 'Other', isActive: false }),
        await remove('categories', last),
      ]) {
        expect([refused.status, refused.body.code]).toEqual([
          409,
          'last_category',
        ]);
        expect(refused.body.detail).toContain('nobody could submit');
      }
      expect(await left()).toMatchObject([{ id: last, name: 'Bug' }]);
      const renamed = await patch('categories', last, { name: 'Other' });
      expect(renamed.status).toBe(200);
      expect((await submit(last)).status).toBe(201);
      // "Retire it instead" would be a wrong way out.
      expect((await remove('categories', last)).body.code).toBe(
        'last_category',
      );
      // The retired ones do not count.
      expect((await remove('categories', all[1])).status).toBe(204);
      await patch('categories', all[2], { isActive: true });
      expect((await retire(last)).status).toBe(200);
    });

    it.each<[string, typeof retire]>([
      ['retire', retire],
      ['delete', (id) => remove('categories', id)],
    ])(
      'stays when two admins %s the last two at the same moment',
      async (_name, act) => {
        await retire(all[2]);
        await retire(all[3]);
        const answers = await Promise.all([act(all[0]), act(all[1])]);
        expect(
          answers.filter(({ body }) => body?.code === 'last_category'),
        ).toHaveLength(1);
        expect(await left()).toHaveLength(1);
      },
    );
  });

  it('a retired category leaves the form and stays on its requests', async () => {
    const id = await addRequest(prisma, {
      title: 'An old request',
      category: categories.bug,
    });
    const retired = await patch('categories', categories.bug, {
      isActive: false,
    });
    expect(retired.body).toMatchObject({ isActive: false, requestCount: 1 });
    const ids = async () =>
      (await bootstrap()).categories.map(({ id }: Item) => id);
    expect(await ids()).not.toContain(categories.bug);
    const { body } = await send('get', `/api/requests/${id}`, alice);
    expect(body.category.name).toBe('Bug');
    const submitted = await submit(categories.bug);
    expect(submitted.status).toBe(400);
    await patch('categories', categories.bug, { isActive: true });
    expect(await ids()).toContain(categories.bug);
  });

  describe('a status', () => {
    it('changes its colour and its progress', async () => {
      const { status, body } = await patch('statuses', statuses.planned, {
        color: 'pink',
        progress: 100,
      });
      expect(status).toBe(200);
      expect(body).toMatchObject({ color: 'pink', progress: 100 });
      const closed = await patch('statuses', statuses.planned, {
        progress: null,
      });
      expect(closed.body).toMatchObject({ color: 'pink', progress: null });
    });

    it.each<[string, unknown]>([
      ['color', 'red'],
      ['color', null],
      ['progress', -1],
      ['progress', 101],
      ['progress', 2.5],
      ['progress', '30'],
      ['isDefault', false],
      ['isDefault', null],
    ])('refuses %s = %j', async (key, value) => {
      const { status, body } = await patch('statuses', statuses.planned, {
        [key]: value,
      });
      expect([status, body.errors[0].field]).toEqual([400, key]);
    });

    it('needs a colour and a progress when it is new', async () => {
      const { status, body } = await add('statuses', { name: 'Fresh' });
      expect(status).toBe(400);
      const fields = body.errors.map(({ field }: { field: string }) => field);
      expect(new Set(fields)).toEqual(new Set(['color', 'progress']));
    });
  });

  describe('the default status', () => {
    const makeDefault = (id: string) =>
      patch('statuses', id, { isDefault: true });

    it('moves to another status, and new requests get it', async () => {
      const { status, body } = await makeDefault(statuses.planned);
      expect([status, body.isDefault]).toEqual([200, true]);
      expect((await defaultsNow()).map(({ id }) => id)).toEqual([
        statuses.planned,
      ]);
      const submitted = await submit(categories.bug);
      expect(submitted.body.status.id).toBe(statuses.planned);
    });

    it('cannot be retired or deleted', async () => {
      const retired = await patch('statuses', statuses.new, {
        isActive: false,
      });
      const removed = await remove('statuses', statuses.new);
      const both = await patch('statuses', statuses.planned, {
        isDefault: true,
        isActive: false,
      });
      for (const { status, body } of [retired, removed, both])
        expect([status, body.code]).toEqual([409, 'default_status']);
      expect((await defaultsNow()).map(({ id }) => id)).toEqual([statuses.new]);
    });

    it('cannot be a retired one, unless it comes back in the same step', async () => {
      await patch('statuses', statuses.planned, { isActive: false });
      const { status, body } = await makeDefault(statuses.planned);
      expect([status, body.code]).toEqual([409, 'default_status']);
      const back = await patch('statuses', statuses.planned, {
        isActive: true,
        isDefault: true,
      });
      expect(back.body).toMatchObject({ isActive: true, isDefault: true });
    });

    it('is switched in one step: nothing changes when a part fails', async () => {
      // The database refuses the second half: a rule that only this test has.
      await prisma.$executeRawUnsafe(
        `ALTER TABLE statuses ADD CONSTRAINT test_only CHECK (NOT (is_default AND id = '${statuses.planned}'))`,
      );
      try {
        expect((await makeDefault(statuses.planned)).status).toBe(500);
      } finally {
        await prisma.$executeRawUnsafe(
          'ALTER TABLE statuses DROP CONSTRAINT test_only',
        );
      }
      expect((await defaultsNow()).map(({ id }) => id)).toEqual([statuses.new]);
    });

    it('is exactly one, and in use, when several admins act at once', async () => {
      const others = [
        statuses.planned,
        statuses.done,
        statuses.new,
        statuses.planned,
      ];
      for (let round = 0; round < 3; round++) {
        const answers = await Promise.all(
          others.flatMap((id) => [
            makeDefault(id),
            patch('statuses', id, { isActive: false }),
            patch('statuses', id, { isActive: true }),
          ]),
        );
        for (const { status } of answers) expect([200, 409]).toContain(status);
        const now = await defaultsNow();
        expect(now).toHaveLength(1);
        expect(now[0].isActive).toBe(true);
      }
    });

    it('is gone when a submit arrives with the old one: 409, not 500', async () => {
      let answer: ReturnType<typeof submit> | undefined;
      // The change is done, but not yet visible: the submit still gets the old default.
      await prisma.$transaction(async (transaction) => {
        await transaction.status.delete({ where: { id: statuses.new } });
        await transaction.status.update({
          where: { id: statuses.planned },
          data: { isDefault: true },
        });
        answer = submit(categories.bug);
        await waitForBlocked(transaction, 1);
      });
      const { status, body } = await answer!;
      expect([status, body.code]).toEqual([409, 'choice_deleted']);
      expect((await submit(categories.bug)).status).toBe(201);
    });
  });
});
