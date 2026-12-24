import { runTool } from './run-tool.js';

/** Empties the database and runs all migrations, with the same command as a deployment. */
export function prepareDatabase(url: string | undefined) {
  const name = (url && new URL(url).pathname.split('/')[1]) || '';
  if (!name.endsWith('_test')) {
    throw new Error(
      `These tests empty their database, so its name must end in _test. It is "${name}".`,
    );
  }
  const run = (args: string[], input?: string) => {
    const { status, stdout, stderr } = runTool('prisma', args, {
      env: { ...process.env, DATABASE_URL: url },
      input,
    });
    if (status !== 0) throw new Error(`prisma failed:\n${stdout}\n${stderr}`);
  };
  run(
    ['db', 'execute', '--stdin'],
    'DROP SCHEMA public CASCADE; CREATE SCHEMA public;',
  );
  run(['migrate', 'deploy']);
}

/** Vitest runs this once before all e2e tests. */
export default () => prepareDatabase(process.env.TEST_DATABASE_URL);
