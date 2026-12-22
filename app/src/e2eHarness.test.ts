// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import config from '../playwright.config';
import { checkServedBuild } from '../e2e/support/servedBuild';

describe('e2e harness', () => {
  const dist = mkdtempSync(join(tmpdir(), 'vl-dist-'));
  const served: Record<string, string> = {};
  let server: Server;
  let url = '';
  beforeAll(async () => {
    mkdirSync(join(dist, 'assets'));
    writeFileSync(
      join(dist, 'index.html'),
      '<script src="./assets/index-a.js"></script>',
    );
    writeFileSync(join(dist, 'assets/index-a.js'), 'mine()');
    server = createServer((req, res) => {
      const body = served[req.url!];
      res.writeHead(body === undefined ? 404 : 200).end(body);
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterAll(() => {
    server.close();
    rmSync(dist, { recursive: true });
  });

  it('accepts a server of the local build, and rejects any other', async () => {
    served['/'] = '<script src="./assets/index-a.js"></script>';
    served['/assets/index-a.js'] = 'mine()';
    await expect(checkServedBuild(url, dist)).resolves.toBeUndefined();
    served['/assets/index-a.js'] = 'theirs()';
    await expect(checkServedBuild(url, dist)).rejects.toThrow(
      /does not serve this checkout's build: assets\/index-a\.js/,
    );
    served['/'] = '<script src="./assets/index-b.js"></script>';
    await expect(checkServedBuild(url, dist)).rejects.toThrow(
      /does not serve this checkout's build: index\.html/,
    );
    await expect(checkServedBuild(url, join(dist, 'none'))).rejects.toThrow(
      /No local build/,
    );
  });

  it('builds its own site, on a free port, and never reuses a server', () => {
    const servers = [config.webServer!].flat();
    expect(servers.map((s) => s.reuseExistingServer)).toEqual([false, false]);
    expect(servers[0].command).toMatch(/^npm run build && /);
    for (const s of servers) expect(s.url).not.toMatch(/:(4173|5174)\//);
    for (const s of servers) expect(s.command).toContain('--bypass-lock'); // vite otherwise refuses while another one runs here
    expect(config.globalSetup).toBeTruthy();
  });
});
