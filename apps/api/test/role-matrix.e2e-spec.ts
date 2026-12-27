import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './support/app.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { IdentityAdmin } from '../src/modules/identity/index.js';
import {
  addRequest,
  categories,
  emptyBoard,
  resetTaxonomy,
  statuses,
} from './support/board.js';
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
  ['DELETE /api/me', 401, 204, 409],
  ['GET /api/requests', 401, 200, 200],
  ['POST /api/requests', 401, 201, 201],
  ['GET /api/requests/similar', 401, 200, 200],
  ['GET /api/requests/:id', 401, 200, 200],
  ['PATCH /api/requests/:id', 401, 403, 403],
  ['DELETE /api/requests/:id', 401, 403, 204],
  ['PUT /api/requests/:id/vote', 401, 200, 200],
  ['DELETE /api/requests/:id/vote', 401, 200, 200],
  ['GET /api/admin/comments', 401, 403, 200],
  ['POST /api/admin/comments/:id/approve', 401, 403, 200],
  ['GET /api/admin/invitations', 401, 403, 200],
  ['POST /api/admin/invitations', 401, 403, 201],
  ['DELETE /api/admin/invitations/:id', 401, 403, 204],
  ['PATCH /api/admin/requests/:id', 401, 403, 200],
  ['GET /api/admin/settings', 401, 403, 200],
  ['PATCH /api/admin/settings', 401, 403, 200],
  ['GET /api/admin/categories', 401, 403, 200],
  ['POST /api/admin/categories', 401, 403, 201],
  ['PUT /api/admin/categories/order', 401, 403, 200],
  ['PATCH /api/admin/categories/:id', 401, 403, 200],
  ['DELETE /api/admin/categories/:id', 401, 403, 204],
  ['GET /api/admin/statuses', 401, 403, 200],
  ['POST /api/admin/statuses', 401, 403, 201],
  ['PUT /api/admin/statuses/order', 401, 403, 200],
  ['PATCH /api/admin/statuses/:id', 401, 403, 200],
  ['DELETE /api/admin/statuses/:id', 401, 403, 204],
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
  'POST /api/admin/invitations': { email: 'dave@example.com' },
  'PATCH /api/admin/settings': { 'ui.theme': 'dark' },
  'POST /api/admin/categories': { name: 'From the matrix', nameAr: 'مصفوفة' },
  'PUT /api/admin/categories/order': { ids: Object.values(categories) },
  'PATCH /api/admin/categories/:id': { nameAr: 'تغيير' },
  'POST /api/admin/statuses': {
    name: 'From the matrix',
    nameAr: 'مصفوفة',
    color: 'teal',
    progress: 10,
  },
  'PUT /api/admin/statuses/order': { ids: Object.values(statuses) },
  'PATCH /api/admin/statuses/:id': { nameAr: 'تغيير' },
  'PATCH /api/me': { displayName: 'Changed' },
  'PATCH /api/me/settings': { 'ui.theme': 'dark' },
  'PATCH /api/requests/:id': { title: 'Changed by the matrix' },
};

/** Good queries, for the routes that need one. */
const queries: Record<string, object> = {
  'GET /api/requests/similar': { title: 'matrix' },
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
    app = await createTestApp({
      override: (builder) =>
        builder
          .overrideProvider(IdentityAdmin)
          .useValue({ deleteUser: async () => undefined }),
    });
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await prisma.appSetting.deleteMany();
    await prisma.request.deleteMany();
    await resetTaxonomy(prisma);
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
      await resetTaxonomy(prisma);
      const id = await addRequest(prisma, {
        title: 'Written by bob',
        author: bob.sub,
        comments: ['visible'],
      });
      const comment = await prisma.comment.findFirstOrThrow();
      const invitation = await prisma.invitation.create({
        data: { email: 'carol@example.com' },
      });
      // Not used by bob's request, so that it can be deleted.
      const idOf: Record<string, string> = {
        requests: id,
        comments: comment.id,
        invitations: invitation.id,
        categories: categories.question,
        statuses: statuses.planned,
      };
      const [method, path] = route
        .replace(':id', idOf[/(\w+)\/:id/.exec(route)?.[1] ?? ''])
        .split(' ');
      const tokens = [undefined, await tokenOf(alice), await tokenOf(admin)];
      const answers: number[] = [];
      for (const token of tokens) {
        const call = request(app.getHttpServer())
          [method.toLowerCase() as 'get'](path)
          .query(queries[route] ?? {})
          .send(bodies[route]);
        if (token) call.set('Authorization', `Bearer ${token}`);
        answers.push((await call).status);
      }
      expect(answers).toEqual(expected);
    },
  );
});
