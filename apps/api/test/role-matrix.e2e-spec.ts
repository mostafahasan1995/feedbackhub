import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './support/app.js';
import { admin, alice, tokenOf } from './support/issuer.js';

type Row = [route: string, anonymous: number, user: number, admin: number];

/** Every route and what each role gets. A new route needs a row here. */
const matrix: Row[] = [
  ['GET /api/health/live', 200, 200, 200],
  ['GET /api/health/ready', 200, 200, 200],
  ['GET /api/bootstrap', 401, 200, 200],
  ['GET /api/requests', 401, 200, 200],
  // The docs page and its files. They show the shape of the API and no data.
  ['GET /api/docs', 200, 200, 200],
  ['GET /api/docs/', 200, 200, 200],
  ['GET /api/docs/index.html', 200, 200, 200],
  ['GET /api/docs/swagger-ui-init.js', 200, 200, 200],
  ['GET /api/docs/docs/swagger-ui-init.js', 200, 200, 200],
  ['GET /api/docs/LICENSE', 404, 404, 404],
  ['GET /api/docs-json', 200, 200, 200],
  ['GET /api/docs-yaml', 200, 200, 200],
];

/** NestJS registers the logger, a middleware, under this path. */
const middlewarePath = '/api{/*splat}';

interface Layer {
  route?: { path: string; methods: Record<string, boolean> };
}

/** What Express really serves, not what the decorators or the document say. */
function servedRoutes(app: NestExpressApplication): string[] {
  const { stack } = app.getHttpAdapter().getInstance().router as {
    stack: Layer[];
  };
  return stack.flatMap(({ route }) =>
    route && route.path !== middlewarePath
      ? Object.keys(route.methods).map(
          (method) => `${method.toUpperCase()} ${route.path}`,
        )
      : [],
  );
}

describe('role matrix', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(() => app.close());

  it('has one row for every route', () => {
    expect(matrix.map(([route]) => route).toSorted()).toEqual(
      servedRoutes(app).toSorted(),
    );
  });

  it.each(matrix)(
    '%s: anonymous %i, user %i, admin %i',
    async (route, ...expected) => {
      const [method, path] = route.split(' ');
      const tokens = [undefined, await tokenOf(alice), await tokenOf(admin)];
      const statuses: number[] = [];
      for (const token of tokens) {
        const call = request(app.getHttpServer())[
          method.toLowerCase() as 'get'
        ](path);
        if (token) call.set('Authorization', `Bearer ${token}`);
        statuses.push((await call).status);
      }
      expect(statuses).toEqual(expected);
    },
  );
});
