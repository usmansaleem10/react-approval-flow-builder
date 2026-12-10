// Packs every publishable package exactly as npm would receive it, then lints the tarballs:
// publint (package.json and exports), arethetypeswrong (type resolution in every module mode),
// and a dry-run listing of the files that would ship.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const packages = ['packages/approval-flow-core', 'packages/react-approval-flow'];
const out = mkdtempSync(join(tmpdir(), 'approval-flow-pack-'));

const run = (cmd, args, cwd = root) => {
  console.log(`\n$ ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, { cwd, stdio: 'inherit' });
};

for (const pkg of packages) {
  const dir = join(root, pkg);
  run('pnpm', ['pack', '--dry-run'], dir);
  run('pnpm', ['pack', '--pack-destination', out], dir);
}

for (const tarball of readdirSync(out).filter((f) => f.endsWith('.tgz'))) {
  const file = join(out, tarball);
  run('pnpm', ['exec', 'publint', 'run', file, '--strict']);
  // ESM-only packages: CommonJS `require` resolution is intentionally unsupported.
  run('pnpm', ['exec', 'attw', file, '--profile', 'esm-only', '--exclude-entrypoints', './styles.css']);
}

console.log(`\nAll package checks passed. Tarballs in ${out}`);
