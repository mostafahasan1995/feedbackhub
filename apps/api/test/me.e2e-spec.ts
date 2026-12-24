import type { NestExpressApplication } from '@nestjs/platform-express';
import type { JWTPayload } from 'jose';
import { PrismaService } from '../src/database/prisma.service.js';
import { createTestApp } from './support/app.js';
import {
  addRequest,
  categories,
  emptyBoard,
  statuses,
} from './support/board.js';
import { clientOf } from './support/client.js';
import { admin, alice, bob } from './support/issuer.js';

const nowhere = '99999999-0000-4000-8000-000000000001';
const defaults = {
  'ui.theme': 'system',
  'ui.language': 'en',
  'list.sort': 'new',
  'list.status': null,
  'list.category': null,
  'notifications.emailOnComment': true,
};

describe('my profile and preferences', () => {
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

  const me = async (person: JWTPayload = alice) =>
    (await send('get', '/api/me', person)).body;
  const rename = (body: object, person: JWTPayload = alice) =>
    send('patch', '/api/me', person, body);
  const set = (body: object, person: JWTPayload = alice) =>
    send('patch', '/api/me/settings', person, body);
  const settingsOf = async (person: JWTPayload = alice) =>
    (await send('get', '/api/bootstrap', person)).body.settings;
  const setApp = (body: object) =>
    send('patch', '/api/admin/settings', admin, body);

  it('shows who I am, the defaults, and nothing of my own at first', async () => {
    expect(await me()).toEqual({
      id: alice.sub,
      email: alice.email,
      displayName: alice.name,
      defaults,
      own: {},
    });
  });

  describe('the display name', () => {
    it('changes mine only, everywhere', async () => {
      const id = await addRequest(prisma, { title: 'Written by alice' });
      const { status, body } = await rename({ displayName: '  Ali H. ' });
      expect(status).toBe(200);
      expect(body).toEqual({ ...(await me()), displayName: 'Ali H.' });
      const { body: request } = await send('get', `/api/requests/${id}`, bob);
      expect(request.author.displayName).toBe('Ali H.');
      const { body: start } = await send('get', '/api/bootstrap', alice);
      expect(start.user.displayName).toBe('Ali H.');
      expect((await me(bob)).displayName).toBe(bob.name);
    });

    it.each(['Al', '😀'.repeat(2), 'a'.repeat(40), '😀'.repeat(40)])(
      'accepts "%s"',
      async (displayName) => {
        expect((await rename({ displayName })).body.displayName).toBe(
          displayName,
        );
      },
    );

    it.each<[string, unknown]>([
      ['displayName', 'A'],
      ['displayName', ' A '],
      ['displayName', 'a'.repeat(41)],
      ['displayName', '\u200b\u200b\u200b'],
      ['displayName', '\u2060 \u00ad\ufe0f'],
      ['displayName', '\u2800\u2800\u2800'],
      ['displayName', '\ufffc \ufffc'],
      ['displayName', null],
      ['displayName', 42],
      ['email', 'other@feedbackhub.test'],
      ['id', bob.sub],
      ['roles', ['admin']],
    ])('refuses %s = %j', async (field, value) => {
      const { status, body } = await rename({ [field]: value });
      expect([status, body.errors[0].field]).toEqual([400, field]);
      expect(await me()).toMatchObject({
        id: alice.sub,
        email: alice.email,
        displayName: alice.name,
      });
    });
  });

  describe('PATCH /api/me/settings', () => {
    it.each<[keyof typeof defaults, unknown, unknown]>([
      ['ui.theme', 'light', 'dark'],
      ['ui.language', 'ar', 'en'],
      ['list.sort', 'top', 'new'],
      ['list.status', statuses.planned, statuses.done],
      ['list.category', categories.bug, categories.question],
      ['notifications.emailOnComment', false, true],
    ])(
      '%s: mine wins over the app, and null removes the row',
      async (key, ofApp, mine) => {
        await setApp({ [key]: ofApp });
        const { status, body } = await set({ [key]: mine });
        expect(status).toBe(200);
        expect(body).toMatchObject({
          defaults: { ...defaults, [key]: ofApp },
          own: { [key]: mine },
        });
        expect(await me()).toEqual(body);
        expect((await settingsOf())[key]).toEqual(mine);
        expect((await settingsOf(bob))[key]).toEqual(ofApp);

        const reset = await set({ [key]: null });
        expect(reset.status).toBe(200);
        expect(reset.body.own).toEqual({});
        expect(await prisma.userSetting.count()).toBe(0);
        expect((await settingsOf())[key]).toEqual(ofApp);
      },
    );

    it('follows a new default again after a reset, and before the first choice', async () => {
      await set({ 'list.sort': 'new' });
      await setApp({ 'list.sort': 'top' });
      // The same value as the default of that time, but a choice.
      expect((await settingsOf())['list.sort']).toBe('new');
      expect((await settingsOf(bob))['list.sort']).toBe('top');
      await set({ 'list.sort': null });
      expect((await settingsOf())['list.sort']).toBe('top');
    });

    it.each([
      ['list.status', statuses.planned],
      ['list.category', categories.bug],
    ])(
      '%s: "any" is my own "no filter", also against the app',
      async (key, id) => {
        await setApp({ [key]: id });
        const { body } = await set({ [key]: 'any' });
        expect(body.own).toEqual({ [key]: null });
        expect((await settingsOf())[key]).toBeNull();
        expect((await set({ [key]: null })).body.own).toEqual({});
        expect((await settingsOf())[key]).toBe(id);
      },
    );

    it('takes several keys, leaves the others, and changes a value', async () => {
      await set({ 'ui.theme': 'dark', 'list.sort': 'top' });
      const { body } = await set({ 'ui.theme': 'light', 'list.sort': null });
      expect(body.own).toEqual({ 'ui.theme': 'light' });
      expect((await set({})).body.own).toEqual({ 'ui.theme': 'light' });
    });

    it('removes only my row', async () => {
      await set({ 'ui.theme': 'dark' });
      await set({ 'ui.theme': 'dark' }, bob);
      await set({ 'ui.theme': null });
      expect((await me(bob)).own).toEqual({ 'ui.theme': 'dark' });
    });

    it.each<[string, unknown]>([
      // Only an admin sets these, and only for everybody.
      ['registration.policy', 'open'],
      ['registration.allowedDomains', []],
      ['comments.requireApproval', false],
      ['submissions.maxPerDay', 50],
      ['submissions.maxPerDay', null],
      ['features.similarRequests', false],
      ['no.such.key', 'x'],
      ['userId', bob.sub],
      ['ui.theme', 'blue'],
      ['ui.theme', 'any'],
      ['ui.language', 'de'],
      ['list.sort', 1],
      ['list.status', 'planned'],
      ['list.status', nowhere],
      ['list.category', nowhere],
      ['list.category', ''],
      ['notifications.emailOnComment', 'no'],
    ])(
      'refuses %s = %j, and saves nothing of this call',
      async (key, value) => {
        for (const person of [alice, admin]) {
          const { status, body } = await set(
            { 'ui.theme': 'dark', [key]: value },
            person,
          );
          expect([status, body.code]).toEqual([400, 'validation_failed']);
          expect(body.errors).toEqual([
            { field: key, message: expect.any(String) },
          ]);
        }
        expect(await prisma.userSetting.count()).toBe(0);
      },
    );

    it('keeps ids in small letters, as everything else that compares them', async () => {
      const { id } = await prisma.category.create({
        data: { name: 'Capitals', sortOrder: 9 },
      });
      try {
        const capitals = { 'list.category': id.toUpperCase() };
        expect((await set(capitals)).body.own).toEqual({ 'list.category': id });
        const { body } = await send(
          'patch',
          '/api/admin/settings',
          admin,
          capitals,
        );
        expect(body['list.category']).toBe(id);
      } finally {
        await prisma.category.delete({ where: { id } });
      }
    });

    it('takes parallel changes of one user', async () => {
      const answers = await Promise.all(
        Array.from({ length: 10 }, (_, index) =>
          set(
            index % 2
              ? { 'ui.theme': 'dark', 'list.sort': 'top' }
              : { 'list.sort': 'top', 'ui.theme': 'dark' },
          ),
        ),
      );
      expect(new Set(answers.map(({ status }) => status))).toEqual(
        new Set([200]),
      );
      expect((await me()).own).toEqual({
        'ui.theme': 'dark',
        'list.sort': 'top',
      });
    });
  });
});
