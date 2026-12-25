// A fake Google for tests: the Identity Services script and the Drive v3 endpoints the app uses, in memory. Synthetic data
// only; no real account or network is involved. Used by the unit tests (as a `fetch` replacement) and by Playwright
// (`page.route`), so both exercise the same behaviour.
//
//   const g = new FakeGoogle();            // accounts 'A', 'B', ... each get their own app folder
//   g.drive('A').files                     // what Drive holds
//   g.fail({ status: 403, reason: 'storageQuotaExceeded' })   // the next matching request fails
//   g.expireTokens()                       // every issued token now answers 401
import { createHash } from 'node:crypto';

export interface Req {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: Uint8Array;
}
export interface Res {
  status: number; // -1: the request took effect but the answer is lost (a timeout)
  headers?: Record<string, string>;
  body?: Uint8Array | string;
}
export interface Fault {
  /// Which requests: a substring of "METHOD url", or a function.
  when?: string | ((r: Req) => boolean);
  status: number;
  reason?: string;
  /// How many times (default 1); Infinity: always.
  times?: number;
}
interface DFile {
  id: string;
  name: string;
  appProperties: Record<string, string>;
  bytes: Uint8Array;
  /// When its content was last written (a change of its properties alone does not count), in Google's time.
  modified?: number;
}
/// Google's own time: every write is later than the one before.
export class Clock {
  now = Date.UTC(2026, 0, 1);
  tick(ms = 1) {
    return (this.now += ms);
  }
}
const TOKEN_MS = 3599_000;

const enc = new TextEncoder();
const dec = new TextDecoder();
const json = (status: number, o: unknown): Res => ({
  status,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(o),
});
const err = (status: number, reason = '', message = 'error'): Res =>
  json(status, { error: { code: status, message, errors: [{ reason }] } });

const sums = new WeakMap<Uint8Array, string>();
function sha256(bytes: Uint8Array): string {
  const known = sums.get(bytes);
  if (known) return known;
  const sum = createHash('sha256').update(bytes).digest('hex');
  sums.set(bytes, sum);
  return sum;
}
/// What Drive says of a file, as far as `fields` asks for it.
const about = (f: DFile, fields: string, sums: boolean) => ({
  id: f.id,
  ...(fields.includes('size') ? { size: String(f.bytes.length) } : {}),
  ...(fields.includes('sha256Checksum') && sums
    ? { sha256Checksum: sha256(f.bytes) }
    : {}),
  ...(fields.includes('modifiedTime')
    ? { modifiedTime: new Date(f.modified ?? 0).toISOString() }
    : {}),
  ...(fields.includes('appProperties')
    ? { appProperties: f.appProperties }
    : {}),
});

function find(hay: Uint8Array, needle: Uint8Array, from = 0): number {
  outer: for (let i = from; i <= hay.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++)
      if (hay[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}

/// "multipart/related": the metadata part (JSON), then the media part.
function parseMultipart(
  body: Uint8Array,
  type: string,
): { meta: Record<string, unknown>; data: Uint8Array } {
  const b = /boundary=(.+)$/.exec(type)?.[1];
  if (!b) throw new Error('no boundary');
  const delim = enc.encode(`--${b}`);
  const crlf2 = enc.encode('\r\n\r\n');
  const p1 = find(body, delim);
  const h1 = find(body, crlf2, p1);
  const p2 = find(body, delim, h1);
  const meta = JSON.parse(dec.decode(body.slice(h1 + 4, p2 - 2)));
  const h2 = find(body, crlf2, p2);
  const end = find(body, enc.encode(`\r\n--${b}--`), h2);
  return { meta, data: body.slice(h2 + 4, end) };
}

export class FakeDrive {
  files = new Map<string, DFile>();
  private next = 0;
  /// Test switch: the next media download returns damaged bytes.
  corruptNextDownload = false;
  /// Test switch: whether files have a checksum (Drive gives it "if available").
  checksums = true;
  /// Test switch: how many resumable sessions were opened.
  resumable = 0;
  private sessions = new Map<
    string,
    { meta: Record<string, unknown>; fileId?: string }
  >();
  constructor(
    public account: string,
    private clock = new Clock(),
  ) {}

  count(kind?: string) {
    return [...this.files.values()].filter(
      (f) => !kind || f.appProperties.kind === kind,
    ).length;
  }
  props(kind: string, id: string) {
    return [...this.files.values()].find(
      (f) => f.appProperties.kind === kind && f.appProperties.id === id,
    );
  }
  storeId() {
    return [...this.files.values()].find(
      (f) => f.appProperties.kind === 'store',
    )?.id;
  }

  handle(r: Req): Res {
    const u = new URL(r.url);
    const path = u.pathname;
    const m = r.method;
    if (path === '/drive/v3/files/generateIds' && m === 'GET') {
      const n = Number(u.searchParams.get('count') ?? 1);
      return json(200, {
        ids: Array.from(
          { length: n },
          () =>
            `fid${this.account}${++this.next}x${Math.random().toString(36).slice(2, 8)}`,
        ),
      });
    }
    if (path === '/drive/v3/about' && m === 'GET') {
      const fields = u.searchParams.get('fields') ?? '';
      if (!fields) return err(400, 'required');
      const user = {
        permissionId: `account-${this.account}`,
        emailAddress: `${this.account}@example.com`,
        displayName: `Person ${this.account}`,
      };
      return json(200, {
        user: Object.fromEntries(
          Object.entries(user).filter(([k]) => fields.includes(k)),
        ),
      });
    }
    if (path === '/drive/v3/files' && m === 'GET') {
      if (u.searchParams.get('spaces') !== 'appDataFolder')
        return err(400, 'badRequest');
      const all = [...this.files.values()];
      const size = Number(u.searchParams.get('pageSize') ?? 100);
      const from = Number(u.searchParams.get('pageToken') ?? 0);
      const page = all.slice(from, from + size);
      const fields = u.searchParams.get('fields') ?? '';
      return json(200, {
        files: page.map((f) => about(f, fields, this.checksums)),
        ...(from + size < all.length
          ? { nextPageToken: String(from + size) }
          : {}),
      });
    }
    let mm = /^\/drive\/v3\/files\/([^/]+)$/.exec(path);
    if (mm && m === 'GET') {
      const f = this.files.get(mm[1]);
      if (!f) return err(404, 'notFound');
      if (u.searchParams.get('alt') !== 'media')
        return json(
          200,
          about(f, u.searchParams.get('fields') ?? '', this.checksums),
        );
      let bytes = f.bytes;
      if (this.corruptNextDownload) {
        this.corruptNextDownload = false;
        bytes = bytes.slice();
        bytes[0] = bytes[0] ^ 0xff;
      }
      return {
        status: 200,
        headers: { 'content-type': 'application/octet-stream' },
        body: bytes,
      };
    }
    if (mm && m === 'PATCH') {
      const meta = JSON.parse(dec.decode(r.body));
      return this.told(u, this.store(mm[1], meta));
    }
    if (mm && m === 'DELETE') {
      if (!this.files.delete(mm[1])) return err(404, 'notFound');
      return { status: 204 };
    }
    // uploads
    mm = /^\/upload\/drive\/v3\/files(?:\/([^/]+))?$/.exec(path);
    if (mm && (m === 'POST' || m === 'PATCH')) {
      const type = u.searchParams.get('uploadType');
      const existing = mm[1];
      if (type === 'multipart') {
        const { meta, data } = parseMultipart(
          r.body,
          r.headers['content-type'] ?? '',
        );
        return this.told(u, this.store(existing, meta, data));
      }
      if (type === 'resumable') {
        this.resumable++;
        const meta = JSON.parse(dec.decode(r.body));
        const sid = `s${this.resumable}`;
        this.sessions.set(sid, { meta, fileId: existing });
        return {
          status: 200,
          headers: {
            location: `https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=${sid}`,
          },
        };
      }
      return err(400, 'badRequest');
    }
    if (path === '/upload/drive/v3/files' && m === 'PUT') {
      const s = this.sessions.get(u.searchParams.get('upload_id') ?? '');
      if (!s) return err(404, 'notFound');
      return this.store(s.fileId, s.meta, r.body);
    }
    return err(404, 'notFound');
  }

  /// The answer to a write: what the file is now, as far as the address asks for it.
  private told(u: URL, res: Res): Res {
    const fields = u.searchParams.get('fields');
    if (res.status !== 200 || !fields) return res;
    const { id } = JSON.parse(res.body as string) as { id: string };
    return json(200, about(this.files.get(id)!, fields, this.checksums));
  }
  private store(
    existing: string | undefined,
    meta: Record<string, unknown>,
    data?: Uint8Array,
  ): Res {
    const props = (meta.appProperties ?? {}) as Record<string, string>;
    if (existing) {
      const f = this.files.get(existing);
      if (!f) return err(404, 'notFound');
      if (data) {
        f.bytes = data;
        f.modified = this.clock.tick();
      }
      const next = { ...f.appProperties } as Record<string, string | null>;
      for (const [k, v] of Object.entries(
        props as Record<string, string | null>,
      )) {
        if (v === null) delete next[k];
        else next[k] = v;
      }
      f.appProperties = next as Record<string, string>;
      if (typeof meta.name === 'string') f.name = meta.name;
      return json(200, { id: f.id });
    }
    const id = String(meta.id ?? `fid${++this.next}`);
    if (this.files.has(id)) return err(409, 'alreadyExists');
    if (!Array.isArray(meta.parents) || meta.parents[0] !== 'appDataFolder')
      return err(400, 'badRequest');
    this.files.set(id, {
      id,
      name: String(meta.name ?? id),
      appProperties: props,
      bytes: data ?? new Uint8Array(),
      modified: this.clock.tick(),
    });
    return json(200, { id });
  }
}

export class FakeGoogle {
  private drives = new Map<string, FakeDrive>();
  private seq = 0;
  clock = new Clock();
  /// token -> when it ends, in Google's time
  private tokens = new Map<string, number>();
  private dead = new Set<string>();
  faults: Fault[] = [];
  revoked: string[] = [];
  /// every Drive request, "METHOD pathname"
  log: string[] = [];

  drive(account = 'A'): FakeDrive {
    let d = this.drives.get(account);
    if (!d) this.drives.set(account, (d = new FakeDrive(account, this.clock)));
    return d;
  }
  /// Issue a token for an account (the GIS script in the page issues "tok:<account>:<n>"; the fake learns it here).
  tokenFor(token: string): string | undefined {
    const m = /^tok:([^:]+):\d+$/.exec(token);
    return m?.[1];
  }
  /// Every token seen so far now answers 401 (they expired); a token issued later works.
  expireTokens() {
    for (const t of this.tokens.keys()) this.dead.add(t);
  }
  fail(f: Fault) {
    this.faults.push({ times: 1, ...f });
  }

  /// Whether a request would come with a token that Google still takes.
  takes(r: Req): boolean {
    const token = (r.headers['authorization'] ?? '').replace(/^Bearer /, '');
    const ends = this.tokens.get(token) ?? Infinity;
    return (
      !!this.tokenFor(token) && !this.dead.has(token) && this.clock.now < ends
    );
  }
  /// Answer one request to `www.googleapis.com`.
  handle(r: Req): Res {
    const u = new URL(r.url);
    this.log.push(`${r.method} ${u.pathname}`);
    const auth = r.headers['authorization'] ?? '';
    const token = auth.replace(/^Bearer /, '');
    const account = this.tokenFor(token);
    if (!account) return err(401, 'authError');
    if (this.dead.has(token)) return err(401, 'authError');
    const ends = this.tokens.get(token) ?? this.clock.now + TOKEN_MS;
    this.tokens.set(token, ends);
    if (this.clock.tick() > ends) return err(401, 'authError');
    for (const f of this.faults) {
      const hit =
        !f.when ||
        (typeof f.when === 'string'
          ? `${r.method} ${r.url}`.includes(f.when)
          : f.when(r));
      if (hit && (f.times ?? 1) > 0) {
        f.times = (f.times ?? 1) - 1;
        if (f.status === -1) {
          this.drive(account).handle(r); // took effect, answer lost
          return { status: -1 };
        }
        return err(f.status, f.reason ?? '');
      }
    }
    return this.drive(account).handle(r);
  }
}

/// The Google Identity Services script as the page loads it from accounts.google.com/gsi/client. Behaviour is steered
/// through `window.__fakeGoogle` (set by the test before the click): account, popup ('ok' | 'blocked' | 'closed' |
/// 'denied'), noScope; it records `requests` (the prompt of each token request) and `revoked`.
export const GIS_SCRIPT = `(function () {
  var cfg = (window.__fakeGoogle = window.__fakeGoogle || {});
  cfg.account = cfg.account || 'A';
  cfg.n = cfg.n || 0;
  cfg.requests = cfg.requests || [];
  cfg.revoked = cfg.revoked || [];
  cfg.loads = (cfg.loads || 0) + 1;
  window.google = { accounts: { oauth2: {
    initTokenClient: function (c) {
      var cl = { callback: c.callback, error_callback: c.error_callback, config: c,
        requestAccessToken: function (o) {
          cfg.requests.push({ prompt: o && o.prompt, scope: c.scope, include_granted_scopes: c.include_granted_scopes, client_id: c.client_id });
          setTimeout(function () {
            var m = cfg.popup || 'ok';
            if (m === 'blocked') return cl.error_callback({ type: 'popup_failed_to_open' });
            if (m === 'closed') return cl.error_callback({ type: 'popup_closed' });
            if (m === 'denied') return cl.callback({ error: 'access_denied' });
            cfg.n++;
            cl.callback({ access_token: 'tok:' + cfg.account + ':' + cfg.n, expires_in: cfg.expiresIn || 3599, scope: cfg.noScope ? '' : c.scope, token_type: 'Bearer' });
          }, 5);
        } };
      return cl;
    },
    hasGrantedAllScopes: function (r, s) { return (r.scope || '').indexOf(s) >= 0; },
    revoke: function (t, done) { cfg.revoked.push(t); if (done) done(); }
  } } };
})();`;
