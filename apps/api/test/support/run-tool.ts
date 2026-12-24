import { spawnSync, type SpawnSyncOptions } from 'node:child_process';

const files = {
  prisma: 'node_modules/prisma/build/index.js',
  oxlint: 'node_modules/oxlint/bin/oxlint',
};

/**
 * Runs a tool with the Node.js that runs the tests. "npx" and the files in
 * node_modules/.bin are scripts, and Windows starts those only through a shell.
 */
export function runTool(
  tool: keyof typeof files,
  args: string[],
  options: Pick<SpawnSyncOptions, 'env' | 'input'> = {},
) {
  return spawnSync(process.execPath, [files[tool], ...args], {
    ...options,
    encoding: 'utf8',
  });
}
