import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/database/prisma.service.js';
import { createTestApp } from './support/app.js';

describe('health', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterEach(() => vi.restoreAllMocks());
  afterAll(() => app.close());

  it('is live and ready when the database answers', async () => {
    const server = app.getHttpServer();
    await request(server).get('/api/health/live').expect(200, { status: 'ok' });
    await request(server)
      .get('/api/health/ready')
      .expect(200, { status: 'ok' });
  });

  it('does not say what it is built with', async () => {
    const response = await request(app.getHttpServer()).get('/api/health/live');
    expect(response.headers).not.toHaveProperty('x-powered-by');
  });

  it('is live but not ready when the database does not answer', async () => {
    vi.spyOn(app.get(PrismaService), '$queryRaw').mockRejectedValue(
      new Error('connect ECONNREFUSED 10.0.0.5:5432'),
    );
    const server = app.getHttpServer();
    await request(server).get('/api/health/live').expect(200);
    const response = await request(server)
      .get('/api/health/ready')
      .expect(503)
      .expect('Content-Type', /^application\/problem\+json/);
    expect(response.body).toMatchObject({
      status: 503,
      code: 'service_unavailable',
    });
    expect(response.text).not.toContain('10.0.0.5');
  });

  it('is not ready when the database is frozen', async () => {
    vi.spyOn(app.get(PrismaService), '$queryRaw').mockReturnValue(
      new Promise(() => {}) as never,
    );
    const start = performance.now();
    const response = await request(app.getHttpServer())
      .get('/api/health/ready')
      .expect(503);
    expect(response.body.code).toBe('service_unavailable');
    expect(performance.now() - start).toBeLessThan(3000);
  });
});
