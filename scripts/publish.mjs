import { spawnSync } from 'node:child_process';

const target = process.argv[2];
const registry = target === 'public' ? 'https://registry.npmjs.org' : process.env.LEEEO_PRIVATE_REGISTRY;
if (!['public', 'private'].includes(target) || !registry) {
  throw new Error('Choose public, or set LEEEO_PRIVATE_REGISTRY and choose private.');
}
const url = new URL(registry);
if (target === 'private' && url.hostname === 'registry.npmjs.org') {
  throw new Error('The private publish target must not be the public registry.');
}
const args = [process.env.npm_execpath, 'publish', ...process.argv.slice(3),
  `--registry=${url.href}`, `--@leeeo:registry=${url.href}`, '--access=public'];
if (target === 'public') args.push('--provenance');
const result = spawnSync(process.execPath, args, { stdio: 'inherit', windowsHide: true });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
