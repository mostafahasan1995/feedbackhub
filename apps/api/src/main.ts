import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import type { Env } from './config/env.js';
import { MailWorker } from './modules/notifications/index.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule, {
  bufferLogs: true,
});
configureApp(app);
const config: ConfigService<Env, true> = app.get(ConfigService);
await app.listen(config.get('PORT', { infer: true }));
app.get(MailWorker).start();
