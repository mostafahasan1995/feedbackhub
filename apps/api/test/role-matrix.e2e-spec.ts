import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './support/app.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { addRequest, categories, emptyBoard } from './support/board.js';
import { admin, alice, bob, tokenOf } from './support/issuer.js';

type Row = [route: string, anonymous: number, user: number, admin: number];

/**
 * Every route and what each role gets. A new route needs a row here.
 * Before each row, bob writes a new request with a comment. The user is alice, and ":id" is bob's.
 */
const matrix: Row[] = [
  ['GET /api/health/live', 200, 200, 200],
  ['GET /api/health/ready', 200, 200, 200],
  ['GET /api/bootstrap', 401, 200, 200],
  ['GET /api/me', 401, 200, 200],
  ['PATCH /api/me', 401, 200, 200],
  ['PATCH /api/me/settings', 401, 200, 200],
  ['GET /api/requests', 401, 200, 200],
  ['POST /api/requests', 401, 201, 201],
  ['GET /api/requests/:id', 401, 200, 200],
  ['PATCH /api/requests/:id', 401, 403, 403],
  ['DELETE /api/requests/:id', 401, 403, 204],
  ['PUT /api/requests/:id/vote', 401, 200, 200],
  ['DELETE /api/requests/:id/vote', 401, 200, 200],
  ['PATCH /api/admin/requests/:id', 401, 403, 200],
  ['GET /api/admin/settings', 401, 403, 200],
  ['PATCH /api/admin/settings', 401, 403, 200],
  ['GET /api/requests/:id/comments', 401, 200, 200],
  ['POST /api/requests/:id/comments', 401, 201, 201],
  ['PATCH /api/comments/:id', 401, 403, 403],
  ['DELETE /api/comments/:id', 401, 403, 204],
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

/** Good bodies, so that a wrong role is the only reason for a refusal. */
const bodies: Record<string, object> = {
  'POST /api/requests': {
    title: 'Written by the matrix',
    description: 'Long enough for the check of the API.',
    categoryId: categories.bug,
  },
  'POST /api/requests/:id/comments': { body: 'Hello' },
  'PATCH /api/comments/:id': { body: 'Changed' },
  'PATCH /api/admin/requests/:id': { pinned: true },
  'PATCH /api/admin/settings': { 'ui.theme': 'dark' },
  'PATCH /api/me': { displayName: 'Changed' },
  'PATCH /api/me/settings': { 'ui.theme': 'dark' },
  'PATCH /api/requests/:id': { title: 'Changed by the matrix' },
};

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
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await prisma.appSetting.deleteMany();
    await prisma.request.deleteMany();
    await prisma.user.deleteMany();
    await app.close();
  });

  it('has one row for every route', () => {
    expect(matrix.map(([route]) => route).toSorted()).toEqual(
      servedRoutes(app).toSorted(),
    );
  });

  it.each(matrix)(
    '%s: anonymous %i, user %i, admin %i',
    async (route, ...expected) => {
      await emptyBoard(prisma);
      const id = await addRequest(prisma, {
        title: 'Written by bob',
        author: bob.sub,
        comments: ['visible'],
      });
      const comment = await prisma.comment.findFirstOrThrow();
      const [method, path] = route
        .replace(':id', route.includes('/comments/:id') ? comment.id : id)
        .split(' ');
      const tokens = [undefined, await tokenOf(alice), await tokenOf(admin)];
      const statuses: number[] = [];
      for (const token of tokens) {
        const call = request(app.getHttpServer())
          [method.toLowerCase() as 'get'](path)
          .send(bodies[route]);
        if (token) call.set('Authorization', `Bearer ${token}`);
        statuses.push((await call).status);
      }
      expect(statuses).toEqual(expected);
    },
  );
});
