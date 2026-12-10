// Renames the npm scope everywhere in the repo, e.g. `node scripts/rename-scope.mjs @acme`.
// The scope lives in package names, imports, docs and configs; this keeps them in sync.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const CURRENT = '@usmansaleem10';
const next = process.argv[2];
if (!next?.startsWith('@') || next.includes('/')) {
  console.error('Usage: node scripts/rename-scope.mjs @new-scope');
  process.exit(1);
}

const root = resolve(import.meta.dirname, '..');
const skip = new Set(['node_modules', '.git', 'dist', 'coverage', 'playwright-report', 'test-results', 'docs']);
const textFile = /\.(ts|tsx|js|mjs|json|md|yml|yaml|css|html)$/;
let changed = 0;

const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (textFile.test(name) && name !== 'pnpm-lock.yaml') {
      const text = readFileSync(path, 'utf8');
      if (text.includes(`${CURRENT}/`)) {
        writeFileSync(path, text.replaceAll(`${CURRENT}/`, `${next}/`));
        changed++;
      }
    }
  }
};
walk(root);
console.log(`Updated ${changed} files. Now update CURRENT in this script and run \`pnpm install\`.`);
