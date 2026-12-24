import { writeFileSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

// "npm run openapi": writes docs/openapi.json. It opens no connection, so any address will do.
process.env.DATABASE_URL ??= 'postgresql://unused';
process.env.OIDC_ISSUER ??= 'http://unused';
process.env.OIDC_JWKS_URI ??= 'http://unused';
process.env.OIDC_AUDIENCE ??= 'unused';
process.env.PUBLIC_URL ??= 'http://unused';
process.env.SMTP_HOST ??= 'unused';
process.env.SMTP_PORT ??= '25';
process.env.MAIL_FROM ??= 'unused@unused';
process.env.KEYCLOAK_ADMIN_URL ??= 'http://unused/admin/realms/unused';
process.env.KEYCLOAK_ADMIN_CLIENT_ID ??= 'unused';
process.env.KEYCLOAK_ADMIN_CLIENT_SECRET ??= 'unused';
process.env.LOG_LEVEL = 'silent';

const { AppModule } = await import('./app.module.js');
const { configureApp } = await import('./app.setup.js');

const app = await NestFactory.create<NestExpressApplication>(AppModule, {
  logger: false,
});
const document = configureApp(app);
writeFileSync(
  '../../docs/openapi.json',
  `${JSON.stringify(document, null, 2)}\n`,
);
await app.close();
