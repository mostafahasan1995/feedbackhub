import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { BootstrapModule } from './bootstrap/bootstrap.module.js';
import { type Env, validateEnv } from './config/env.js';
import { loggerOptions } from './config/logger.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { CommentsModule } from './modules/comments/index.js';
import { IdentityModule } from './modules/identity/index.js';
import { NotificationsModule } from './modules/notifications/index.js';
import { RequestsModule } from './modules/requests/index.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: true,
      validate: validateEnv,
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        pinoHttp: loggerOptions(config.get('LOG_LEVEL', { infer: true })),
      }),
    }),
    DatabaseModule,
    IdentityModule,
    HealthModule,
    BootstrapModule,
    RequestsModule,
    CommentsModule,
    NotificationsModule,
  ],
})
export class AppModule {}
