import type { NestExpressApplication } from '@nestjs/platform-express';
import type { JWTPayload } from 'jose';
import request from 'supertest';
import { tokenOf } from './issuer.js';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** `await send('get', '/api/x', alice)`: a call with a good token of this person. */
export const clientOf =
  (app: NestExpressApplication) =>
  async (method: Method, path: string, person: JWTPayload, body?: object) => {
    const call = request(app.getHttpServer())
      [method](path)
      .set('Authorization', `Bearer ${await tokenOf(person)}`);
    return body ? call.send(body) : call;
  };
