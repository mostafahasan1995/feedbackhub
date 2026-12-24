import type { ModuleMetadata } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
// Starts the test key server and puts its address into the environment.
import './issuer.js';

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
  // Not a static import: the module reads the environment while it loads.
  const { AppModule } = await import('../../src/app.module.js');
  const { configureApp } = await import('../../src/app.setup.js');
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
