import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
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
      categories: [],
      statuses: [],
    });
  });
});
