import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, join } from 'node:path';

const modules = [
  'identity',
  'requests',
  'comments',
  'taxonomy',
  'settings',
  'notifications',
];

/** One file per case, each written as if it belonged to the module "sample". */
function lint(cases: Record<string, string>): string[] {
  const root = mkdtempSync(join('test', 'borders-'));
  try {
    const folder = join(root, 'modules', 'sample');
    mkdirSync(folder, { recursive: true });
    for (const [name, code] of Object.entries(cases)) {
      writeFileSync(join(folder, `${name}.ts`), code);
    }
    const { stdout } = spawnSync(
      'node_modules/.bin/oxlint',
      ['--config', '.oxlintrc.json', '--format', 'json', root],
      { encoding: 'utf8' },
    );
    const { diagnostics } = JSON.parse(stdout) as {
      diagnostics: { code: string; severity: string; filename: string }[];
    };
    return diagnostics
      .filter(({ code, severity }) =>
        `${severity} ${code}`.includes('error eslint(no-restricted-imports)'),
      )
      .map(({ filename }) => basename(filename, '.ts'))
      .toSorted();
  } finally {
    rmSync(root, { recursive: true });
  }
}

describe('module borders', () => {
  it('keeps the inside of every module private', () => {
    const cases = Object.fromEntries(
      modules.flatMap((name) => {
        const path = `../${name}/${name}.repository.js`;
        return [
          [`${name}-import`, `import { x } from '${path}'; void x;`],
          [
            `${name}-type`,
            `import type { X } from '${path}'; export type Y = X;`,
          ],
          [`${name}-reexport`, `export { x } from '${path}';`],
          [`${name}-dynamic`, `export const y = () => import('${path}');`],
        ];
      }),
    );
    expect(lint(cases)).toEqual(Object.keys(cases).toSorted());
  });

  it('allows the index of every module', () => {
    const cases = Object.fromEntries(
      modules.map((name) => [
        name,
        `import { x } from '../${name}/index.js'; void x;`,
      ]),
    );
    expect(lint(cases)).toEqual([]);
  });

  it('knows every module', () => {
    const folder = 'src/modules';
    const found = existsSync(folder) ? readdirSync(folder) : [];
    expect(modules).toEqual(expect.arrayContaining(found));
  });
});
