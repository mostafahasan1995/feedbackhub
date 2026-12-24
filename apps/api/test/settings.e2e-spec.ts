import type { NestExpressApplication } from '@nestjs/platform-express';
import type { JWTPayload } from 'jose';
import { PrismaService } from '../src/database/prisma.service.js';
import { createTestApp } from './support/app.js';
import { categories, emptyBoard, statuses } from './support/board.js';
import { clientOf } from './support/client.js';
import { admin, alice, bob } from './support/issuer.js';

const nowhere = '99999999-0000-4000-8000-000000000001';
const defaults = {
  'registration.policy': 'open',
  'registration.allowedDomains': [],
  'comments.requireApproval': false,
  'submissions.maxPerDay': 10,
  'features.similarRequests': true,
  'ui.theme': 'system',
  'ui.language': 'en',
  'list.sort': 'new',
  'list.status': null,
  'list.category': null,
  'notifications.emailOnComment': true,
};
type Key = keyof typeof defaults;

describe('settings', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let send: ReturnType<typeof clientOf>;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    send = clientOf(app);
  });
  beforeEach(() => emptyBoard(prisma));
  afterAll(async () => {
    await emptyBoard(prisma);
    await prisma.user.deleteMany();
    await app.close();
  });

  const url = '/api/admin/settings';
  const read = async () => (await send('get', url, admin)).body;
  const change = (body: object, person: JWTPayload = admin) =>
    send('patch', url, person, body);
  /** What the web app of this person gets. */
  const seenBy = async (person: JWTPayload) => {
    const { body } = await send('get', '/api/bootstrap', person);
    return body.settings;
  };
  const appRow = (key: string, value: unknown) =>
    prisma.appSetting.create({ data: { key, value: value as never } });
  const ownRow = (person: { sub: string }, key: string, value: unknown) =>
    prisma.userSetting.create({
      data: { userId: person.sub, key, value: value as never },
    });

  describe('the resolution order', () => {
    it.each<[Key, unknown, unknown, unknown]>([
      ['ui.theme', 'system', 'dark', 'light'],
      ['ui.language', 'en', 'ar', 'en'],
      ['list.sort', 'new', 'top', 'new'],
      ['list.status', null, statuses.planned, statuses.done],
      ['list.category', null, categories.bug, categories.question],
      ['notifications.emailOnComment', true, false, true],
    ])(
      '%s: the code says %j, the app %j, the user %j',
      async (key, code, ofApp, ofUser) => {
        expect((await seenBy(alice))[key]).toEqual(code);

        // The user alone: no row of the app is needed.
        await ownRow(bob, key, ofApp);
        expect((await seenBy(bob))[key]).toEqual(ofApp);
        expect((await seenBy(alice))[key]).toEqual(code);

        await appRow(key, ofApp);
        expect((await seenBy(alice))[key]).toEqual(ofApp);

        await ownRow(alice, key, ofUser);
        expect((await seenBy(alice))[key]).toEqual(ofUser);
        // The admin's page shows the app's value, whatever a user has chosen.
        expect((await read())[key]).toEqual(ofApp);

        await prisma.userSetting.deleteMany();
        expect((await seenBy(alice))[key]).toEqual(ofApp);
      },
    );

    it('lets a user choose "no filter" against a filter of the app', async () => {
      await appRow('list.status', statuses.planned);
      await prisma.$executeRaw`
        INSERT INTO user_settings (user_id, key, value)
        VALUES (${alice.sub}::uuid, 'list.status', 'null')`;
      expect((await seenBy(alice))['list.status']).toBeNull();
      expect((await seenBy(bob))['list.status']).toBe(statuses.planned);
    });

    it("ignores a user's row for a key that only an admin may set", async () => {
      await ownRow(alice, 'features.similarRequests', false);
      const { body } = await send('get', '/api/bootstrap', alice);
      expect(body.features).toEqual({ similarRequests: true });
    });

    it('skips a stored value that is not valid any more', async () => {
      await appRow('list.sort', 'top');
      await ownRow(alice, 'list.sort', 'random');
      await appRow('ui.theme', 7);
      await appRow('a.key.of.an.old.version', true);
      const seen = await seenBy(alice);
      expect([seen['list.sort'], seen['ui.theme']]).toEqual(['top', 'system']);
      expect(await read()).toEqual({ ...defaults, 'list.sort': 'top' });
    });

    it('skips a filter while its status or category is retired', async () => {
      await appRow('list.status', statuses.planned);
      await ownRow(alice, 'list.status', statuses.done);
      await appRow('list.category', categories.bug);
      const retire = (isActive: boolean) =>
        Promise.all([
          prisma.status.update({
            where: { id: statuses.done },
            data: { isActive },
          }),
          prisma.category.update({
            where: { id: categories.bug },
            data: { isActive },
          }),
        ]);
      try {
        await retire(false);
        const seen = await seenBy(alice);
        expect(seen['list.status']).toBe(statuses.planned);
        expect(seen['list.category']).toBeNull();
      } finally {
        await retire(true);
      }
      expect((await seenBy(alice))['list.status']).toBe(statuses.done);
    });
  });

  describe('GET and PATCH /api/admin/settings', () => {
    it('starts with the defaults of the code', async () => {
      expect(await read()).toEqual(defaults);
    });

    it.each<[Key, unknown]>([
      ['registration.policy', 'domain_restricted'],
      ['registration.policy', 'invite_only'],
      ['registration.allowedDomains', ['acme.example', 'sub.acme.example']],
      ['registration.allowedDomains', []],
      ['comments.requireApproval', true],
      ['submissions.maxPerDay', 1],
      ['submissions.maxPerDay', 50],
      ['features.similarRequests', false],
      ['ui.theme', 'dark'],
      ['ui.language', 'ar'],
      ['list.sort', 'top'],
      ['list.status', statuses.planned],
      ['list.category', categories.bug],
      ['notifications.emailOnComment', false],
    ])('saves %s = %j and nothing else', async (key, value) => {
      const { status, body } = await change({ [key]: value });
      expect(status).toBe(200);
      expect(body).toEqual({ ...defaults, [key]: value });
      expect(await read()).toEqual(body);
      const rows = await prisma.appSetting.findMany();
      expect(rows).toEqual([
        { key, value, updatedBy: admin.sub, updatedAt: expect.any(Date) },
      ]);
    });

    it('changes a saved value, also back to "no filter"', async () => {
      await change({ 'list.status': statuses.planned, 'list.sort': 'top' });
      const { body } = await change({ 'list.status': null });
      expect(body).toEqual({ ...defaults, 'list.sort': 'top' });
      const before = await prisma.appSetting.findUniqueOrThrow({
        where: { key: 'list.sort' },
      });
      await change({ 'list.sort': 'new' });
      const after = await prisma.appSetting.findUniqueOrThrow({
        where: { key: 'list.sort' },
      });
      expect(after.value).toBe('new');
      expect(after.updatedAt.getTime()).toBeGreaterThan(
        before.updatedAt.getTime(),
      );
    });

    it('remembers who changed it last', async () => {
      await appRow('ui.theme', 'light');
      await change({ 'ui.theme': 'dark' });
      expect(await prisma.appSetting.findMany()).toMatchObject([
        { value: 'dark', updatedBy: admin.sub },
      ]);
    });

    it.each<[string, unknown]>([
      ['no.such.key', true],
      ['ui', { theme: 'dark' }],
      ['registration.policy', 'closed'],
      ['registration.policy', null],
      ['registration.allowedDomains', 'acme.example'],
      ['registration.allowedDomains', ['no domain']],
      ['registration.allowedDomains', null],
      ['comments.requireApproval', 'true'],
      ['comments.requireApproval', 1],
      ['submissions.maxPerDay', 0],
      ['submissions.maxPerDay', 51],
      ['submissions.maxPerDay', 2.5],
      ['submissions.maxPerDay', '5'],
      ['submissions.maxPerDay', null],
      ['features.similarRequests', null],
      ['ui.theme', 'blue'],
      ['ui.language', 'de'],
      ['list.sort', 'title'],
      ['list.status', 'planned'],
      ['list.status', nowhere],
      ['list.category', nowhere],
      ['list.category', statuses.new],
      ['notifications.emailOnComment', null],
    ])(
      'refuses %s = %j, and saves nothing of this call',
      async (key, value) => {
        const { status, body } = await change({
          'submissions.maxPerDay': 5,
          [key]: value,
        });
        expect([status, body.code]).toEqual([400, 'validation_failed']);
        expect(body.errors).toEqual([
          { field: key, message: expect.any(String) },
        ]);
        expect(await prisma.appSetting.count()).toBe(0);
      },
    );

    it('refuses a retired status as the default filter', async () => {
      const { id } = await prisma.status.create({
        data: { name: 'Retired', color: 'teal', sortOrder: 9, isActive: false },
      });
      try {
        const { status, body } = await change({ 'list.status': id });
        expect([status, body.errors[0].field]).toEqual([400, 'list.status']);
      } finally {
        await prisma.status.delete({ where: { id } });
      }
    });

    it('is closed for a user', async () => {
      await appRow('submissions.maxPerDay', 5);
      for (const answer of [
        await send('get', url, alice),
        await change({ 'submissions.maxPerDay': 50 }, alice),
      ]) {
        expect([answer.status, answer.body.code]).toEqual([403, 'forbidden']);
        expect(answer.body).not.toHaveProperty(['submissions.maxPerDay']);
      }
      expect((await read())['submissions.maxPerDay']).toBe(5);
    });

    it('takes changes of two admins at the same moment', async () => {
      const answers = await Promise.all(
        Array.from({ length: 10 }, (_, index) =>
          change(
            index % 2
              ? { 'ui.theme': 'dark', 'list.sort': 'top' }
              : { 'list.sort': 'top', 'ui.theme': 'dark' },
          ),
        ),
      );
      expect(answers.map(({ status }) => status)).toEqual(
        Array.from({ length: 10 }, () => 200),
      );
      expect(await read()).toEqual({
        ...defaults,
        'ui.theme': 'dark',
        'list.sort': 'top',
      });
    });
  });

  it('keeps the settings when the admin who saved them is deleted, but not those of a user', async () => {
    await change({ 'ui.theme': 'dark' });
    await ownRow(alice, 'ui.theme', 'light');
    await prisma.user.deleteMany();
    expect(await prisma.appSetting.findMany()).toMatchObject([
      { key: 'ui.theme', value: 'dark', updatedBy: null },
    ]);
    expect(await prisma.userSetting.count()).toBe(0);
  });

  // Two replicas in Kubernetes. A cache in the memory of one would show here.
  it('reaches every running copy of the API with the next request', async () => {
    const other = await createTestApp();
    try {
      const sendOther = clientOf(other);
      const submit = async () => {
        const { status } = await sendOther('post', '/api/requests', alice, {
          title: 'Export to PDF',
          description: 'Finance asks for a PDF every month.',
          categoryId: categories.feature,
        });
        return status;
      };
      expect(await submit()).toBe(201);
      await change({ 'submissions.maxPerDay': 1 });
      expect(await submit()).toBe(429);
      await change({ 'submissions.maxPerDay': 2 });
      expect([await submit(), await submit()]).toEqual([201, 429]);

      const theme = async () =>
        (await sendOther('get', '/api/bootstrap', alice)).body.settings[
          'ui.theme'
        ];
      expect(await theme()).toBe('system');
      await change({ 'ui.theme': 'dark' });
      expect(await theme()).toBe('dark');
    } finally {
      await other.close();
    }
  });

  it('refuses a new user from another domain, and lets everybody work who is there', async () => {
    const guest = {
      ...alice,
      sub: '00000000-0000-4000-8000-0000000000aa',
      email: 'gina@other.example',
    };
    const colleague = {
      ...guest,
      sub: '00000000-0000-4000-8000-0000000000bb',
      email: 'carl@acme.example',
    };
    await change({
      'registration.policy': 'domain_restricted',
      'registration.allowedDomains': ['acme.example'],
    });
    const refused = await send('get', '/api/bootstrap', guest);
    expect([refused.status, refused.body.code]).toEqual([
      403,
      'registration_refused',
    ]);
    expect(await prisma.user.count({ where: { id: guest.sub } })).toBe(0);
    expect((await send('get', '/api/bootstrap', colleague)).status).toBe(200);
    // Alice's domain is not on the list either, but she was here before.
    expect((await send('get', '/api/requests', alice)).status).toBe(200);

    await change({ 'registration.policy': 'open' });
    expect((await send('get', '/api/bootstrap', guest)).status).toBe(200);
  });
});
