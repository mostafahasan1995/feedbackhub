import { Body, Controller, Get, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Type } from 'class-transformer';
import { IsInt, IsString, MinLength, ValidateNested } from 'class-validator';
import { PARAMS_PROVIDER_TOKEN } from 'nestjs-pino';
import request from 'supertest';
import { loggerOptions } from '../src/config/logger.js';
import { Public } from '../src/common/auth/index.js';
import { createTestApp } from './support/app.js';

class InnerDto {
  @IsInt()
  size: number;
}

class SampleDto {
  @IsString()
  @MinLength(3)
  title: string;

  @ValidateNested()
  @Type(() => InnerDto)
  inner: InnerDto;
}

@Public()
@Controller('sample')
class SampleController {
  @Post()
  create(@Body() body: SampleDto) {
    return { isDto: body instanceof SampleDto };
  }

  @Get('crash')
  crash() {
    throw new Error('password of the database is hunter2');
  }
}

describe('errors and logs', () => {
  let app: NestExpressApplication;
  const lines: string[] = [];

  beforeAll(async () => {
    app = await createTestApp({
      controllers: [SampleController],
      override: (builder) =>
        builder.overrideProvider(PARAMS_PROVIDER_TOKEN).useValue({
          pinoHttp: [
            loggerOptions('info'),
            { write: (line: string) => void lines.push(line) },
          ],
        }),
    });
  });

  beforeEach(() => {
    lines.length = 0;
  });
  afterAll(() => app.close());

  const post = (body: object) =>
    request(app.getHttpServer()).post('/api/sample').send(body);

  it('passes a valid body on as an instance of its DTO', async () => {
    await post({ title: 'abc', inner: { size: 1 } }).expect(201, {
      isDto: true,
    });
  });

  it('answers 400 with one entry per wrong field', async () => {
    const response = await post({ title: 'a', inner: { size: 'x' } })
      .expect(400)
      .expect('Content-Type', /^application\/problem\+json/);
    expect(response.body).toEqual({
      status: 400,
      title: 'Bad Request',
      detail: 'Some fields are not valid.',
      code: 'validation_failed',
      errors: [
        {
          field: 'title',
          message: 'title must be longer than or equal to 3 characters',
        },
        {
          field: 'inner.size',
          message: 'size must be an integer number',
        },
      ],
    });
  });

  it('refuses a field that the DTO does not have', async () => {
    const response = await post({
      title: 'abc',
      inner: { size: 1 },
      pinned: true,
    }).expect(400);
    expect(response.body.errors).toEqual([
      { field: 'pinned', message: 'property pinned should not exist' },
    ]);
  });

  it('answers 400 to a body that is not JSON', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/sample')
      .set('Content-Type', 'application/json')
      .send('{"title":')
      .expect(400)
      .expect('Content-Type', /^application\/problem\+json/);
    expect(response.body).toMatchObject({ status: 400, code: 'bad_request' });
  });

  it('answers 404 to an unknown path', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/nothing')
      .expect(404)
      .expect('Content-Type', /^application\/problem\+json/);
    expect(response.body).toMatchObject({
      status: 404,
      title: 'Not Found',
      code: 'not_found',
    });
  });

  it('answers 500 without the cause, and logs the cause', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/sample/crash')
      .expect(500)
      .expect('Content-Type', /^application\/problem\+json/);
    expect(response.body).toEqual({
      status: 500,
      title: 'Internal Server Error',
      detail: 'Something went wrong on the server.',
      code: 'internal_server_error',
    });
    expect(lines.join('')).toContain('hunter2');
  });

  it('writes JSON logs with the request id of the response header', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/sample/crash')
      .set('Authorization', 'Bearer secret-token')
      .set('Cookie', 'session=secret-cookie')
      .set('X-Request-Id', 'chosen-by-the-caller');
    const id = response.headers['x-request-id'];
    expect(id).toMatch(/^[0-9a-f-]{36}$/);

    const entries = lines.map((line) => JSON.parse(line));
    expect(entries.length).toBeGreaterThanOrEqual(2);
    expect(entries.every((entry) => entry.req.id === id)).toBe(true);
    expect(lines.join('')).not.toMatch(/secret-|chosen-by/);
  });

  it('logs the path of a call, but not what the user searched or wrote', async () => {
    const server = app.getHttpServer();
    await request(server).get('/api/sample/crash?title=my%20secret&q=plan');
    await request(server).get('/api/nothing?q=my%20secret');
    const urls = lines.map((line) => JSON.parse(line).req.url);
    expect(new Set(urls)).toEqual(
      new Set(['/api/sample/crash', '/api/nothing']),
    );
    expect(lines.join('')).not.toMatch(/secret|plan/);
  });
});
