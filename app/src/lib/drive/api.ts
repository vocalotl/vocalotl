// A small Drive v3 client over `fetch` (no Google library). Everything lives in the app's hidden folder
// (`spaces=appDataFolder`). Design: docs/design/drive-security-review.md section 3.9.
//   - One Drive file per item and per mark (`plan.ts`), told apart by its `appProperties`. An item is really deleted, never
//     overwritten: Drive keeps older versions of a file's content for a while, but `files.delete` is permanent.
//   - Files are created with an id from `files.generateIds`, so a retry after a timeout answers 409 and never makes a
//     duplicate.
//   - Rate limits and server errors are retried with truncated exponential backoff.
import { API_URL, UPLOAD_URL } from './config';
import { DriveError } from './errors';
import { dropToken, signInNow, type SignIn } from './gis';
import type { DriveFile, DriveMark, Kind, Listing } from './plan';

/// The file that tells one Drive store from another; its file id is the id of the store. `closing`: "Delete everything"
/// was confirmed and is under way. That flag is only ever set. `asks`: who is about to set it, each with the moment, in
/// Google's time, after which its request can no longer arrive.
export interface Store {
  id: string;
  closing: boolean;
  asks: Record<string, number>;
  /// When the file was last written, in Google's time: that moment has passed.
  time: number;
}
export interface Folder extends Listing {
  stores: Store[];
  /// The ids of every file in the folder, whatever it is.
  all: string[];
  /// Files left from a store that is gone: they count nowhere else.
  strays: string[];
}

export const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const FIELDS = 'id,size,sha256Checksum,modifiedTime,appProperties';
const ASK = 'asked-';
/// For a request that Google took at the last moment, and for clocks that differ within Google.
const MARGIN_MS = 10 * 60_000;
/// A closing request without an answer is given up after this long.
const CLOSE_MS = 30_000;
const RESUMABLE_ABOVE = 5 * 1024 * 1024;
const MAX_TRIES = 5;

let sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/// Test hook: replace the pause between retries.
export function setSleep(f: (ms: number) => Promise<void>) {
  sleep = f;
}
export const backoffMs = (n: number, jitter = Math.random() * 1000) =>
  Math.min(2 ** n * 1000 + jitter, 32000);

const signedOut = (kind: 'auth' | 'ended') =>
  new DriveError(kind, 'Sign in with Google to continue.');
/// The answer to a request: read whole, so that nothing is waited for between it and what is done with it.
interface Answer {
  bytes: Uint8Array;
  headers: Headers;
}
const parse = (bytes: Uint8Array): unknown =>
  JSON.parse(new TextDecoder().decode(bytes));
function fail(s: number, bytes: Uint8Array): never {
  let reason = '';
  try {
    const j = parse(bytes) as {
      error?: { errors?: { reason?: string }[]; status?: string };
    };
    reason = j.error?.errors?.[0]?.reason ?? j.error?.status ?? '';
  } catch {
    /* no body */
  }
  if (s === 401) throw signedOut('auth');
  if (reason === 'storageQuotaExceeded')
    throw new DriveError('quota', 'Your Google storage is full.');
  if (
    s === 429 ||
    reason === 'userRateLimitExceeded' ||
    reason === 'rateLimitExceeded' ||
    reason === 'sharingRateLimitExceeded'
  )
    throw new DriveError('rate', 'Google is busy. Try again in a moment.');
  if (s === 403)
    throw new DriveError('forbidden', 'Google did not allow this.');
  if (s === 404) throw new DriveError('notfound', 'Not found in Google Drive.');
  if (s === 409) throw new DriveError('exists', 'Already in Google Drive.');
  if (s >= 500)
    throw new DriveError('server', 'Google Drive had a problem. Try again.');
  throw new DriveError('other', `Google Drive answered ${s}.`);
}

const VERSION = '3';
type Props = Record<string, string>;
interface RawFile {
  id?: string;
  size?: string;
  sha256Checksum?: string;
  modifiedTime?: string;
  appProperties?: Props;
}
const isKind = (k: string | undefined): k is Kind =>
  k === 'progress' || k === 'recording' || k === 'goal';
const isId = (id: string | undefined): id is string => !!id && ID_RE.test(id);
const count = (v: string | undefined) => {
  const n = Number(v ?? 0);
  return Number.isInteger(n) && n >= 0 ? n : 0;
};

/// Sort one file of the folder into the list. Files that are not ours (no valid properties) are ignored.
function read(f: RawFile, into: Folder) {
  const p = f.appProperties;
  if (!f.id || p?.v !== VERSION) return;
  if (p.kind === 'store') {
    const asks = Object.entries(p).flatMap(([key, until]) =>
      // one that cannot be read never runs out
      key.startsWith(ASK) ? [[key, Number(until) || Infinity] as const] : []);
    into.stores.push({
      id: f.id,
      closing: p.closing === '1',
      asks: Object.fromEntries(asks),
      time: Date.parse(f.modifiedTime ?? '') || 0,
    });
    return;
  }
  if (!isId(p.id)) return;
  if (p.kind === 'mark') {
    if (
      isKind(p.of) &&
      (p.why === 'deleted' ||
        (p.why === 'copy' && isId(p.into)) ||
        (p.why === 'removed' && p.gone))
    )
      into.marks.push({
        of: p.of,
        id: p.id,
        why: p.why,
        gone: p.gone,
        ...(isId(p.into) ? { into: p.into } : {}),
      });
  } else if (isKind(p.kind))
    into.files.push({
      file: f.id,
      kind: p.kind,
      id: p.id,
      of: isId(p.of) ? p.of : p.id,
      size: count(f.size),
      sha: f.sha256Checksum,
      root: isId(p.root) ? p.root : p.id,
      hash: p.hash ?? '',
      n: count(p.n),
      alone: p.alone === '1',
      ...(isId(p.awaits) ? { awaits: p.awaits } : {}),
      rate: count(p.rate),
      ...(p.out === 'deleted' || p.out === 'removed' ? { out: p.out } : {}),
    });
}
const nothing = (): Folder => ({
  files: [],
  marks: [],
  stores: [],
  all: [],
  strays: [],
});

const odd = () =>
  new DriveError('server', 'Google Drive had a problem. Try again.');
/// What a new file is. `in`: the store it belongs to.
export type FileProps = (
  | ({ kind: Kind } & Pick<DriveFile, 'id'> &
      Partial<
        Pick<
          DriveFile,
          'of' | 'root' | 'hash' | 'n' | 'alone' | 'rate' | 'awaits'
        >
      >)
  | ({ kind: 'mark' } & DriveMark)
  | { kind: 'store' }
) & { in?: string };

function describe(p: FileProps): { name: string; appProperties: Props } {
  const about: Props = { v: VERSION };
  for (const [k, v] of Object.entries(p))
    if (v !== undefined && v !== false) about[k] = v === true ? '1' : String(v);
  if (p.kind === 'store') return { name: 'store.json', appProperties: about };
  const name =
    p.kind === 'mark'
      ? `${p.why}-${p.of}-${p.id}.json`
      : `${p.kind}-${p.id}.${p.kind === 'recording' ? 'pcm' : 'json'}`;
  return { name, appProperties: about };
}

function multipart(meta: object, bytes: Uint8Array) {
  const b = `vocalotl${crypto.randomUUID().replaceAll('-', '')}`;
  const head = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/octet-stream\r\n\r\n`;
  return {
    body: new Blob([head, bytes as BlobPart, `\r\n--${b}--`]),
    type: `multipart/related; boundary=${b}`,
  };
}

const NOW = 'id,modifiedTime,appProperties';
const amend = (
  file: string,
  appProperties: Record<string, string | null>,
  fields = NOW,
) =>
  [
    'PATCH',
    `${API_URL}/files/${file}?fields=${fields}`,
    JSON.stringify({ appProperties }),
    { 'Content-Type': 'application/json; charset=UTF-8' },
  ] as const;
/// The one request whose address ends in `fields=id,appProperties`: the check with a real account blocks it by that.
const CLOSE = 'id,appProperties';
/// Drive, for one run: a sync, a "Delete everything", a move, a delete or a read. The run stays on the sign-in it was started
/// on. Once that is over nothing more is sent, whoever is signed in by then, and an answer that still comes counts for
/// nothing (`ended`).
export class Drive {
  constructor(private readonly on: SignIn) {}

  get over() {
    return this.on.over;
  }
  /// Before each request, and before an answer changes what this browser has or remembers.
  check() {
    if (this.over) throw signedOut('ended');
  }
  revoke() {
    return this.on.revoke();
  }

  private async once(
    method: string,
    url: string,
    body?: BodyInit,
    headers: Record<string, string> = {},
    signal?: AbortSignal,
  ): Promise<Answer> {
    this.check();
    let res: Response | undefined;
    let bytes: Uint8Array | undefined;
    try {
      res = await fetch(url, {
        method,
        headers: { ...headers, Authorization: this.on.bearer() },
        body,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal,
      });
      bytes = new Uint8Array(await res.arrayBuffer());
    } catch {
      /* the connection ended before or within the answer */
    }
    this.check();
    if (!res || !bytes) throw new DriveError('offline', 'You are offline.');
    if (res.status === 401) dropToken();
    if (!res.ok) fail(res.status, bytes);
    return { bytes, headers: res.headers };
  }
  /// Run one request, retrying rate-limit and server errors with backoff, then give up.
  private async call(
    method: string,
    url: string,
    body?: BodyInit,
    headers?: Record<string, string>,
  ): Promise<Answer> {
    for (let n = 0; ; n++) {
      try {
        return await this.once(method, url, body, headers);
      } catch (e) {
        if (e instanceof DriveError && e.retryable && n < MAX_TRIES - 1) {
          await sleep(backoffMs(n));
          continue;
        }
        throw e;
      }
    }
  }
  /// Every file of the app folder, all pages, as Drive gives it.
  private async listFiles(): Promise<RawFile[]> {
    const out: RawFile[] = [];
    let page = '';
    do {
      const q = new URLSearchParams({
        spaces: 'appDataFolder',
        pageSize: '1000',
        fields: `nextPageToken,files(${FIELDS})`,
      });
      if (page) q.set('pageToken', page);
      const j = parse(
        (await this.call('GET', `${API_URL}/files?${q}`)).bytes,
      ) as {
        files?: RawFile[];
        nextPageToken?: string;
      };
      out.push(...(j.files ?? []));
      page = j.nextPageToken ?? '';
    } while (page);
    return out;
  }
  /// The folder as Drive lists it. A list can lag behind or skip a file while others change, so a store that is missing from
  /// it (`mine`, or one that a file names) is asked for by its id.
  async listAll(mine?: string): Promise<Folder> {
    const raw = await this.listFiles();
    const out = nothing();
    for (const f of raw) if (f.appProperties?.kind === 'store') read(f, out);
    const gone = new Set<string>();
    for (const id of new Set([mine, ...raw.map((f) => f.appProperties?.in)])) {
      if (!isId(id) || out.stores.some((s) => s.id === id)) continue;
      const s = await this.store(id);
      if (s) out.stores.push(s);
      else gone.add(id);
    }
    for (const f of raw) {
      if (!f.id) continue;
      out.all.push(f.id);
      if (gone.has(f.appProperties?.in ?? '')) out.strays.push(f.id);
      else if (f.appProperties?.kind !== 'store') read(f, out);
    }
    return out;
  }

  /// One file as it is now, asked for by its id: null when it is gone. A list can be out of date; this is what counts
  /// before anything is removed.
  private async one(file: string): Promise<Folder | null> {
    const q = new URLSearchParams({ fields: FIELDS });
    try {
      const f = parse(
        (await this.call('GET', `${API_URL}/files/${file}?${q}`)).bytes,
      ) as RawFile;
      // an answer that is not about this file says nothing about it
      if (f.id !== file) throw odd();
      const out = nothing();
      read(f, out);
      return out;
    } catch (e) {
      if (e instanceof DriveError && e.kind === 'notfound') return null;
      throw e;
    }
  }
  /// An item, unless it is gone or about to be erased.
  async alive(file: string): Promise<DriveFile | null> {
    const f = (await this.one(file))?.files[0];
    return f && !f.out ? f : null;
  }
  async store(id: string): Promise<Store | null> {
    return (await this.one(id))?.stores[0] ?? null;
  }

  async generateId(): Promise<string> {
    const q = new URLSearchParams({ count: '1', space: 'appDataFolder' });
    const j = parse(
      (await this.call('GET', `${API_URL}/files/generateIds?${q}`)).bytes,
    ) as { ids?: string[] };
    const id = j.ids?.[0];
    if (!id) throw new DriveError('other', 'Google Drive gave no file id.');
    return id;
  }

  /// Create a file, or replace its bytes and properties (`replace`: the goal, the one item that changes).
  async upload(
    fileId: string,
    p: FileProps,
    bytes: Uint8Array,
    replace = false,
  ): Promise<void> {
    const create = !replace;
    const meta = create
      ? { id: fileId, parents: ['appDataFolder'], ...describe(p) }
      : describe(p);
    const base = create
      ? `${UPLOAD_URL}/files`
      : `${UPLOAD_URL}/files/${fileId}`;
    const method = create ? 'POST' : 'PATCH';
    if (bytes.byteLength <= RESUMABLE_ABOVE) {
      const m = multipart(meta, bytes);
      await this.call(
        method,
        `${base}?uploadType=multipart&fields=id`,
        m.body,
        {
          'Content-Type': m.type,
        },
      );
      return;
    }
    // resumable: open a session with the metadata, then send the bytes in one request
    const start = await this.call(
      method,
      `${base}?uploadType=resumable&fields=id`,
      JSON.stringify(meta),
      {
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': 'application/octet-stream',
        'X-Upload-Content-Length': String(bytes.byteLength),
      },
    );
    const loc = start.headers.get('Location');
    if (!loc || !loc.startsWith(`${UPLOAD_URL}/`))
      throw new DriveError('other', 'Google Drive gave no upload address.');
    await this.call('PUT', loc, bytes as BodyInit, {
      'Content-Type': 'application/octet-stream',
    });
  }

  async download(fileId: string): Promise<Uint8Array> {
    const { bytes } = await this.call(
      'GET',
      `${API_URL}/files/${fileId}?alt=media`,
    );
    return bytes;
  }

  /// A deleted file is gone for good (files of the app folder cannot be trashed). 404 counts as deleted.
  async remove(fileId: string): Promise<void> {
    try {
      await this.call('DELETE', `${API_URL}/files/${fileId}`);
    } catch (e) {
      if (!(e instanceof DriveError && e.kind === 'notfound')) throw e;
    }
  }

  /// Leave a small file that says something: a mark, or the store. Returns its id.
  async note(p: FileProps & { kind: 'mark' | 'store' }): Promise<string> {
    const file = await this.generateId();
    await this.upload(file, p, new TextEncoder().encode('{}')).catch((e) => {
      if (!(e instanceof DriveError && e.kind === 'exists')) throw e;
    });
    return file;
  }

  /// Say on a file that it is about to be erased. False: it is gone already.
  async announce(file: string, out: 'deleted' | 'removed'): Promise<boolean> {
    try {
      await this.call(...amend(file, { out }));
      return true;
    } catch (e) {
      if (e instanceof DriveError && e.kind === 'notfound') return false;
      throw e;
    }
  }
  /// The store as the answer to a change shows it.
  private changed({ bytes }: Answer, id: string): Store {
    const f = parse(bytes) as RawFile;
    const out = nothing();
    if (f.id === id) read(f, out);
    if (!out.stores.length) throw odd();
    return out.stores[0];
  }
  /// Write the store's content anew, which changes nothing, to learn Google's time. Null: the store is gone.
  async touch(id: string): Promise<Store | null> {
    const m = multipart(
      { appProperties: {} },
      new TextEncoder().encode(JSON.stringify(crypto.randomUUID())),
    );
    try {
      return this.changed(
        await this.call(
          'PATCH',
          `${UPLOAD_URL}/files/${id}?uploadType=multipart&fields=${NOW}`,
          m.body,
          { 'Content-Type': m.type },
        ),
        id,
      );
    } catch (e) {
      if (e instanceof DriveError && e.kind === 'notfound') return null;
      throw e;
    }
  }
  /// Say on a store that a closing request may come, before it is sent. `until`: when it can no longer arrive, because
  /// Google does not take its token any more. Null: the store is gone.
  async ask(s: Store): Promise<number | null> {
    const left = this.on.ends - performance.now();
    const now = await this.touch(s.id);
    if (!now) return null;
    // without a new time from Google nobody could tell when the request is out of date
    if (now.time <= s.time) throw odd();
    const until = Math.ceil(now.time + left + MARGIN_MS);
    const key = `${ASK}${crypto.randomUUID().slice(0, 8)}`;
    const over = Object.entries(now.asks).filter(([, t]) => t < now.time);
    const said = this.changed(
      await this.call(
        ...amend(s.id, {
          [key]: String(until),
          ...Object.fromEntries(over.map(([k]) => [k, null])),
        }),
      ),
      s.id,
    );
    if (said.asks[key] !== until) throw odd();
    return until;
  }
  /// Say that a store is being emptied, after `ask`. `refused`: it certainly did not take effect. After no answer, an error
  /// of the server, or when the sign-in ended before the answer came, that is unknown.
  async closeStore(
    id: string,
  ): Promise<{ refused?: DriveError; unknown?: DriveError }> {
    let unknown: DriveError | undefined;
    for (let n = 0; ; n++) {
      if (this.over)
        return unknown ? { unknown } : { refused: signedOut('ended') };
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), CLOSE_MS);
      try {
        const said = await this.once(
          ...amend(id, { closing: '1' }, CLOSE),
          stop.signal,
        );
        if (!this.changed(said, id).closing) throw odd();
        return {};
      } catch (e) {
        if (!(e instanceof DriveError)) throw e;
        if (['server', 'offline', 'ended'].includes(e.kind)) unknown = e;
        if (e.retryable && n < MAX_TRIES - 1) await sleep(backoffMs(n));
        else return unknown ? { unknown } : { refused: e };
      } finally {
        clearTimeout(timer);
      }
    }
  }
  /// The id of the account that is signed in, and nothing else of it. Asked for only while a "Delete everything" is
  /// unfinished: a store that is not found is gone only when this is its account.
  async account(): Promise<string> {
    const j = parse(
      (await this.call('GET', `${API_URL}/about?fields=user(permissionId)`))
        .bytes,
    ) as { user?: { permissionId?: string } };
    const id = j.user?.permissionId;
    if (!id) throw odd();
    return id;
  }
}
/// Drive on the sign-in of this page now, for a run that starts now.
export function connect(): Drive {
  const on = signInNow();
  if (!on) throw signedOut('auth');
  return new Drive(on);
}
/// Before a list is asked for again because it was out of date.
export const pause = (n: number) => sleep(backoffMs(n));

export async function sha256(bytes: Uint8Array): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(h)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.byteLength === b.byteLength && a.every((x, i) => x === b[i]);
