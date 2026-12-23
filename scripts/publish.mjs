import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PUBLIC_NAME = 'leeeo-charts';
const target = process.argv[2];
const registry = target === 'public' ? 'https://registry.npmjs.org' : process.env.LEEEO_PRIVATE_REGISTRY;
if (!['public', 'private'].includes(target) || !registry) {
  throw new Error('Choose public, or set LEEEO_PRIVATE_REGISTRY and choose private.');
}
const url = new URL(registry);
if (target === 'private' && url.hostname === 'registry.npmjs.org') {
  throw new Error('The private publish target must not be the public registry.');
}

function stagePublicPackage() {
  if (!existsSync('dist/index.js')) throw new Error('Run npm run build first.');
  const { scripts, devDependencies, ...pkg } = JSON.parse(readFileSync('package.json', 'utf8'));
  const stage = mkdtempSync(join(tmpdir(), 'leeeo-charts-public-'));
  for (const file of [...pkg.files, 'LICENSE']) cpSync(file, join(stage, file), { recursive: true });
  for (const file of readdirSync(stage, { recursive: true })) {
    if (!/\.(md|css|js|ts)$/.test(file)) continue;
    const path = join(stage, file);
    writeFileSync(path, readFileSync(path, 'utf8').replaceAll(pkg.name, PUBLIC_NAME));
  }
  writeFileSync(join(stage, 'package.json'), `${JSON.stringify({ ...pkg, name: PUBLIC_NAME }, null, 2)}\n`);
  return stage;
}

const stage = target === 'public' ? stagePublicPackage() : null;
const args = [process.env.npm_execpath, 'publish', ...process.argv.slice(3), `--registry=${url.href}`, '--access=public'];
if (target === 'private') args.push(`--@leeeo:registry=${url.href}`);
if (target === 'public' && process.env.GITHUB_ACTIONS) args.push('--provenance');
const result = spawnSync(process.execPath, args, { cwd: stage ?? process.cwd(), stdio: 'inherit', windowsHide: true });
if (stage) rmSync(stage, { recursive: true, force: true });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
