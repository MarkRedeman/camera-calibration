import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(scriptDir, '../..');
const version = process.env.OPENCV_VERSION ?? '4.13.0';
const outDir = join(rootDir, 'public', 'opencv', version);
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

const variants = {};
for (const variant of ['single', 'threaded']) {
  const dir = join(outDir, variant);
  if (!existsSync(dir)) continue;
  const files = readdirSync(dir)
    .filter((name) => statSync(join(dir, name)).isFile())
    .sort()
    .map((name) => ({ name, bytes: statSync(join(dir, name)).size, sha256: sha256(join(dir, name)) }));
  variants[variant] = { files };
}

const manifest = {
  opencvVersion: version,
  emsdkImage: process.env.EMSCRIPTEN_IMAGE ?? 'docker.io/emscripten/emsdk:4.0.7',
  configSha256: sha256(join(scriptDir, 'opencv_js.config.py')),
  builtAt: new Date().toISOString(),
  variants,
};

writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`[opencv] Wrote ${join(outDir, 'manifest.json')}`);
