import { readFileSync } from 'node:fs';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './support/app.js';

interface Operation {
  responses: Record<string, { content?: Record<string, unknown> }>;
}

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

  // No field has a fraction, and a generated client should know that.
  it('has no plain "number"', async () => {
    const { body } = await request(app.getHttpServer()).get('/api/docs-json');
    const fields = Object.entries(
      body.components.schemas as Record<
        string,
        { properties?: Record<string, { type?: string }> }
      >,
    ).flatMap(([schema, { properties = {} }]) =>
      Object.entries(properties).map(([name, { type }]) => ({
        field: `${schema}.${name}`,
        type,
      })),
    );
    expect(fields.length).toBeGreaterThan(10);
    expect(fields.filter(({ type }) => type === 'number')).toEqual([]);
  });

  it('documents every error as application/problem+json', async () => {
    const { body } = await request(app.getHttpServer()).get('/api/docs-json');
    const operations = Object.entries(
      body.paths as Record<string, Record<string, Operation>>,
    ).flatMap(([path, methods]) =>
      Object.entries(methods).map(
        ([method, { responses }]) => [`${method} ${path}`, responses] as const,
      ),
    );
    const errors = operations.flatMap(([route, responses]) =>
      Object.entries(responses)
        .filter(([status]) => !/^[123]/.test(status))
        .map(([status, { content }]) => ({
          response: `${route} ${status}`,
          types: Object.keys(content ?? {}),
        })),
    );
    expect(errors.map(({ response }) => response)).toEqual(
      expect.arrayContaining([
        'get /api/bootstrap 401',
        'get /api/bootstrap 403',
        'get /api/health/ready 503',
      ]),
    );
    for (const error of errors) {
      expect(error).toEqual({
        response: error.response,
        types: ['application/problem+json'],
      });
    }
  });
});
