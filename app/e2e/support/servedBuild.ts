import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const DIST = resolve(import.meta.dirname, '../../dist');

/// Ports that nothing listens on now, all different. The servers start with --strictPort and are never reused, so a port
/// taken in between stops the run instead of testing another server.
export function freePorts(n: number): number[] {
  const script = `const net = require('node:net');
    const all = Array.from({ length: ${n} }, () => net.createServer());
    let left = all.length;
    for (const s of all) s.listen(0, () => {
      if (--left) return;
      console.log(all.map((x) => x.address().port).join(','));
      for (const x of all) x.close();
    });`;
  return execFileSync(process.execPath, ['-e', script], { encoding: 'utf8' })
    .trim()
    .split(',')
    .map(Number);
}

const sha = (b: Uint8Array) =>
  createHash('sha256').update(b).digest('hex').slice(0, 12);

/// Throws unless `baseUrl` serves the build in `dist`: index.html (which names the hashed main script and style), every
/// file under assets/ and data/, byte for byte.
export async function checkServedBuild(baseUrl: string, dist = DIST) {
  const off =
    'To test a site that is not this build (with E2E_BASE_URL), set E2E_CHECK_BUILD=0.';
  if (!existsSync(join(dist, 'index.html')))
    throw new Error(
      `No local build to compare ${baseUrl} with: ${dist}/index.html is missing. Run "npm run build". ${off}`,
    );
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const files = ['index.html'];
  for (const dir of ['assets', 'data'])
    if (existsSync(join(dist, dir)))
      files.push(...readdirSync(join(dist, dir)).map((f) => `${dir}/${f}`));
  for (const file of files) {
    const url = new URL(file === 'index.html' ? '' : file, base).href;
    const res = await fetch(url, { cache: 'no-store' });
    const served = new Uint8Array(await res.arrayBuffer());
    const local = readFileSync(join(dist, file));
    if (!res.ok || sha(served) !== sha(local))
      throw new Error(
        `${url} does not serve this checkout's build: ${file} is ${res.ok ? sha(served) : `HTTP ${res.status}`} there and ${sha(local)} in ${dist}. ` +
          `Is another checkout's server or an old deployment answering? ${off}`,
      );
  }
}
