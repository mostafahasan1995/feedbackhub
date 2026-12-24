import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { runTool } from './support/run-tool.js';

const modules = [
  'identity',
  'requests',
  'comments',
  'taxonomy',
  'settings',
  'notifications',
];

/** Lints these files in an empty folder. Returns "file: rule" for each error. */
function lint(files: Record<string, string>): string[] {
  const root = mkdtempSync(join('test', 'borders-'));
  try {
    for (const [name, code] of Object.entries(files)) {
      const path = join(root, name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, code);
    }
    const { stdout } = runTool('oxlint', [
      '--config',
      '.oxlintrc.json',
      '--format',
      'json',
      root,
    ]);
    const { diagnostics } = JSON.parse(stdout) as {
      diagnostics: { code: string; severity: string; filename: string }[];
    };
    return diagnostics
      .filter(({ severity }) => severity === 'error')
      .map(({ filename, code }) => {
        const name = relative(root, filename).replaceAll('\\', '/');
        return `${name}: ${code}`;
      })
      .toSorted();
  } finally {
    rmSync(root, { recursive: true });
  }
}

const restricted = 'eslint(no-restricted-imports)';

/** The four ways to reach another file. */
const importsOf = (path: string) => ({
  import: `import { x } from '${path}'; void x;`,
  type: `import type { X } from '${path}'; export type Y = X;`,
  reexport: `export { x } from '${path}';`,
  dynamic: `export const y = () => import('${path}');`,
});

describe('module borders', () => {
  it('keeps the inside of every module private', () => {
    const files = Object.fromEntries(
      modules.flatMap((name) =>
        Object.entries(importsOf(`../${name}/${name}.repository.js`)).map(
          ([way, code]) => [`modules/sample/${name}-${way}.ts`, code],
        ),
      ),
    );
    expect(lint(files)).toEqual(
      Object.keys(files)
        .map((name) => `${name}: ${restricted}`)
        .toSorted(),
    );
  });

  it('allows the index of every module', () => {
    const files = Object.fromEntries(
      modules.map((name) => [
        `modules/sample/${name}.ts`,
        `import { x } from '../${name}/index.js'; void x;`,
      ]),
    );
    expect(lint(files)).toEqual([]);
  });

  // Every module uses "common". If it used a module, the two would load each other.
  it('keeps the modules out of common', () => {
    const files = Object.fromEntries(
      Object.entries(importsOf('../../modules/identity/index.js')).map(
        ([way, code]) => [`common/auth/${way}.ts`, code],
      ),
    );
    expect(lint(files)).toEqual(
      Object.keys(files)
        .map((name) => `${name}: ${restricted}`)
        .toSorted(),
    );
  });

  it('keeps the border inside a folder that is also named common', () => {
    const name = 'modules/taxonomy/common/x.ts';
    const code = importsOf('../../identity/token.service.js').import;
    expect(lint({ [name]: code })).toEqual([`${name}: ${restricted}`]);
  });

  // Lint and types are clean without this rule, and the app stops at the start.
  it('refuses two modules that import each other', () => {
    const errors = lint({
      'modules/identity/index.ts': `export { a } from './a.js';`,
      'modules/identity/a.ts': `import { b } from '../settings/index.js'; export const a = () => b;`,
      'modules/settings/index.ts': `export { b } from './b.js';`,
      'modules/settings/b.ts': `import { a } from '../identity/index.js'; export const b = () => a;`,
    });
    expect(errors).toContain('modules/settings/b.ts: import(no-cycle)');
  });

  it('knows every module', () => {
    const folder = 'src/modules';
    const found = existsSync(folder) ? readdirSync(folder) : [];
    expect(modules).toEqual(expect.arrayContaining(found));
  });
});
