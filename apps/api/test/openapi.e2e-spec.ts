import { readFileSync } from 'node:fs';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './support/app.js';

describe('OpenAPI', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(() => app.close());

  it('shows the page at /api/docs', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/docs')
      .expect(200);
    expect(response.text).toContain('swagger-ui');
  });

  // Fails when a route changed and "npm run openapi" was not run.
  it('serves the same document as docs/openapi.json', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    const file = JSON.parse(readFileSync('../../docs/openapi.json', 'utf8'));
    expect(file).toEqual(response.body);
  });
});
