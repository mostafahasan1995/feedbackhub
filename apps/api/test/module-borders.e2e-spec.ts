import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

const modules = [
  'identity',
  'requests',
  'comments',
  'taxonomy',
  'settings',
  'notifications',
];

/** Lints one line of code as if it were a file of the module "sample". */
function lint(code: string) {
  const root = mkdtempSync(join('test', 'borders-'));
  try {
    const folder = join(root, 'modules', 'sample');
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'sample.service.ts'), code);
    const result = spawnSync(
      'npx',
      ['oxlint', '--config', '.oxlintrc.json', root],
      { encoding: 'utf8' },
    );
    return { failed: result.status !== 0, output: result.stdout };
  } finally {
    rmSync(root, { recursive: true });
  }
}

describe('module borders', () => {
  it.each(modules)('keeps the inside of %s private', (name) => {
    const path = `../${name}/${name}.repository.js`;
    for (const code of [
      `import { x } from '${path}';\nexport const y = x;\n`,
      `import type { X } from '${path}';\nexport type Y = X;\n`,
      `export { x } from '${path}';\n`,
      `export const load = () => import('${path}');\n`,
    ]) {
      const { failed, output } = lint(code);
      expect(output).toContain('no-restricted-imports');
      expect(failed).toBe(true);
    }
  });

  it.each(modules)('allows the index of %s', (name) => {
    const code = `import { x } from '../${name}/index.js';\nexport const y = x;\n`;
    expect(lint(code)).toMatchObject({ failed: false });
  });

  it('knows every module', () => {
    const folder = 'src/modules';
    const found = existsSync(folder) ? readdirSync(folder) : [];
    expect(modules).toEqual(expect.arrayContaining(found));
  });
});
