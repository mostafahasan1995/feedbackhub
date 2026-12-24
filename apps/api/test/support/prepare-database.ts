import { runTool } from './run-tool.js';

export function prepareDatabase(url: string | undefined) {
  runTool('prisma', ['migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: url },
  });
}

export default () => prepareDatabase(process.env.TEST_DATABASE_URL);
