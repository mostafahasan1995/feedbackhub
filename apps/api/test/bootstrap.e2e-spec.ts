import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/database/prisma.service.js';
import { createTestApp } from './support/app.js';
import { alice, tokenOf } from './support/issuer.js';

describe('GET /api/bootstrap', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(() => app.close());

  // toEqual on the whole body: a key that clients must not see would fail here.
  it('sends the user, the settings, the features and the lists', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/bootstrap')
      .set('Authorization', `Bearer ${await tokenOf(alice)}`)
      .expect(200);
    expect(response.body).toEqual({
      user: {
        id: alice.sub,
        email: alice.email,
        displayName: alice.name,
        roles: ['user'],
      },
      settings: {
        'ui.theme': 'system',
        'ui.language': 'en',
        'list.sort': 'new',
        'list.status': null,
        'list.category': null,
        'notifications.emailOnComment': true,
      },
      features: { similarRequests: true },
      categories: ['Bug', 'Feature', 'Improvement', 'Question'].map((name) => ({
        id: expect.any(String),
        name,
      })),
      statuses: [
        ['New', 'blue', 0],
        ['Under review', 'amber', 25],
        ['Planned', 'violet', 50],
        ['In progress', 'pink', 75],
        ['Done', 'green', 100],
        ['Declined', 'grey', null],
      ].map(([name, color, progress]) => ({
        id: expect.any(String),
        name,
        color,
        progress,
        isDefault: name === 'New',
      })),
    });
  });

  it('leaves out what is retired and follows the sort order', async () => {
    const prisma = app.get(PrismaService);
    const rows = await Promise.all([
      prisma.category.create({
        data: { name: 'Retired', sortOrder: 0, isActive: false },
      }),
      prisma.category.create({ data: { name: 'First', sortOrder: 0 } }),
    ]);
    const retired = await prisma.status.create({
      data: { name: 'Retired', sortOrder: 0, isActive: false, color: 'teal' },
    });
    try {
      const { body } = await request(app.getHttpServer())
        .get('/api/bootstrap')
        .set('Authorization', `Bearer ${await tokenOf(alice)}`)
        .expect(200);
      const names = (list: { name: string }[]) => list.map(({ name }) => name);
      expect(names(body.categories)).toEqual([
        'First',
        'Bug',
        'Feature',
        'Improvement',
        'Question',
      ]);
      expect(names(body.statuses)).not.toContain('Retired');
    } finally {
      await prisma.category.deleteMany({
        where: { id: { in: rows.map(({ id }) => id) } },
      });
      await prisma.status.delete({ where: { id: retired.id } });
    }
  });
});
