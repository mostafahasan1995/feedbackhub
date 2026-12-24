import type { ModuleMetadata } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';

interface Options {
  /** Extra controllers that exist only in the test. */
  controllers?: ModuleMetadata['controllers'];
  override?: (builder: TestingModuleBuilder) => TestingModuleBuilder;
}

/** The real app: same modules, prefix, pipe and filter as main.ts. */
export async function createTestApp({
  controllers = [],
  override = (builder) => builder,
}: Options = {}): Promise<NestExpressApplication> {
  const builder = Test.createTestingModule({
    imports: [AppModule],
    controllers,
  });
  const module = await override(builder).compile();
  const app = module.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}
