// A small Drive v3 client over `fetch` (no Google library). Everything lives in the app's hidden folder
// (`spaces=appDataFolder`). Design: docs/design/drive-security-review.md section 3.9.
//   - One Drive file per item and per mark (`plan.ts`), told apart by its `appProperties`. An item is really deleted, never
//     overwritten: Drive keeps older versions of a file's content for a while, but `files.delete` is permanent.
//   - Files are created with an id from `files.generateIds`, so a retry after a timeout answers 409 and never makes a
//     duplicate.
//   - Rate limits and server errors are retried with truncated exponential backoff.
import { API_URL, UPLOAD_URL } from './config';
import { DriveError } from './errors';
import { bearer, dropToken, tokenEnds } from './gis';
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

async function fail(res: Response): Promise<never> {
  let reason = '';
  try {
    const j = (await res.json()) as {
      error?: { errors?: { reason?: string }[]; status?: string };
    };
    reason = j.error?.errors?.[0]?.reason ?? j.error?.status ?? '';
  } catch {
    /* no body */
  }
  const s = res.status;
  if (s === 401) {
    dropToken();
    throw new DriveError('auth', 'Sign in with Google to continue.');
  }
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

async function once(
  method: string,
  url: string,
  body?: BodyInit,
  headers: Record<string, string> = {},
  signal?: AbortSignal,
): Promise<Response> {
  const t = bearer();
  if (!t) throw new DriveError('auth', 'Sign in with Google to continue.');
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: { ...headers, Authorization: `Bearer ${t}` },
      body,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal,
    });
  } catch {
    throw new DriveError('offline', 'You are offline.');
  }
  if (!res.ok) await fail(res);
  return res;
}

/// Run one request, retrying rate-limit and server errors with backoff, then give up.
export async function call(
  method: string,
  url: string,
  body?: BodyInit,
  headers?: Record<string, string>,
): Promise<Response> {
  for (let n = 0; ; n++) {
    try {
      return await once(method, url, body, headers);
    } catch (e) {
      if (e instanceof DriveError && e.retryable && n < MAX_TRIES - 1) {
        await sleep(backoffMs(n));
        continue;
      }
      throw e;
    }
  }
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

/// Every file of the app folder, all pages, as Drive gives it.
async function listFiles(): Promise<RawFile[]> {
  const out: RawFile[] = [];
  let page = '';
  do {
    const q = new URLSearchParams({
      spaces: 'appDataFolder',
      pageSize: '1000',
      fields: `nextPageToken,files(${FIELDS})`,
    });
    if (page) q.set('pageToken', page);
    const j = (await (await call('GET', `${API_URL}/files?${q}`)).json()) as {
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
export async function listAll(mine?: string): Promise<Folder> {
  const raw = await listFiles();
  const out = nothing();
  for (const f of raw) if (f.appProperties?.kind === 'store') read(f, out);
  const gone = new Set<string>();
  for (const id of new Set([mine, ...raw.map((f) => f.appProperties?.in)])) {
    if (!isId(id) || out.stores.some((s) => s.id === id)) continue;
    const s = await store(id);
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
async function one(file: string): Promise<Folder | null> {
  const q = new URLSearchParams({ fields: FIELDS });
  try {
    const f = (await (
      await call('GET', `${API_URL}/files/${file}?${q}`)
    ).json()) as RawFile;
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
const odd = () =>
  new DriveError('server', 'Google Drive had a problem. Try again.');
/// An item, unless it is gone or about to be erased.
export async function alive(file: string): Promise<DriveFile | null> {
  const f = (await one(file))?.files[0];
  return f && !f.out ? f : null;
}
export const store = async (id: string): Promise<Store | null> =>
  (await one(id))?.stores[0] ?? null;

export async function generateId(): Promise<string> {
  const q = new URLSearchParams({ count: '1', space: 'appDataFolder' });
  const j = (await (
    await call('GET', `${API_URL}/files/generateIds?${q}`)
  ).json()) as { ids?: string[] };
  const id = j.ids?.[0];
  if (!id) throw new DriveError('other', 'Google Drive gave no file id.');
  return id;
}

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

/// Create a file, or replace its bytes and properties (`replace`: the goal, the one item that changes).
export async function upload(
  fileId: string,
  p: FileProps,
  bytes: Uint8Array,
  replace = false,
): Promise<void> {
  const create = !replace;
  const meta = create
    ? { id: fileId, parents: ['appDataFolder'], ...describe(p) }
    : describe(p);
  const base = create ? `${UPLOAD_URL}/files` : `${UPLOAD_URL}/files/${fileId}`;
  const method = create ? 'POST' : 'PATCH';
  if (bytes.byteLength <= RESUMABLE_ABOVE) {
    const m = multipart(meta, bytes);
    await call(method, `${base}?uploadType=multipart&fields=id`, m.body, {
      'Content-Type': m.type,
    });
    return;
  }
  // resumable: open a session with the metadata, then send the bytes in one request
  const start = await call(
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
  await call('PUT', loc, bytes as BodyInit, {
    'Content-Type': 'application/octet-stream',
  });
}

export async function download(fileId: string): Promise<Uint8Array> {
  const res = await call('GET', `${API_URL}/files/${fileId}?alt=media`);
  return new Uint8Array(await res.arrayBuffer());
}

/// A deleted file is gone for good (files of the app folder cannot be trashed). 404 counts as deleted.
export async function remove(fileId: string): Promise<void> {
  try {
    await call('DELETE', `${API_URL}/files/${fileId}`);
  } catch (e) {
    if (!(e instanceof DriveError && e.kind === 'notfound')) throw e;
  }
}

/// Leave a small file that says something: a mark, or the store. Returns its id.
export async function note(
  p: FileProps & { kind: 'mark' | 'store' },
): Promise<string> {
  const file = await generateId();
  await upload(file, p, new TextEncoder().encode('{}')).catch((e) => {
    if (!(e instanceof DriveError && e.kind === 'exists')) throw e;
  });
  return file;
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
/// Say on a file that it is about to be erased. False: it is gone already.
export async function announce(
  file: string,
  out: 'deleted' | 'removed',
): Promise<boolean> {
  try {
    await call(...amend(file, { out }));
    return true;
  } catch (e) {
    if (e instanceof DriveError && e.kind === 'notfound') return false;
    throw e;
  }
}
/// The store as the answer to a change shows it.
async function changed(res: Response, id: string): Promise<Store> {
  const f = (await res.json()) as RawFile;
  const out = nothing();
  if (f.id === id) read(f, out);
  if (!out.stores.length) throw odd();
  return out.stores[0];
}
/// Write the store's content anew, which changes nothing, to learn Google's time. Null: the store is gone.
export async function touch(id: string): Promise<Store | null> {
  const m = multipart(
    { appProperties: {} },
    new TextEncoder().encode(JSON.stringify(crypto.randomUUID())),
  );
  try {
    return await changed(
      await call(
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
/// Google does not take its token (`ends`) any more. Null: the store is gone.
export async function ask(
  s: Store,
): Promise<{ until: number; ends: number } | null> {
  const ends = tokenEnds();
  const left = ends - performance.now();
  const now = await touch(s.id);
  if (!now) return null;
  // without a new time from Google nobody could tell when the request is out of date
  if (now.time <= s.time) throw odd();
  const until = Math.ceil(now.time + left + MARGIN_MS);
  const key = `${ASK}${crypto.randomUUID().slice(0, 8)}`;
  const over = Object.entries(now.asks).filter(([, t]) => t < now.time);
  const said = await changed(
    await call(
      ...amend(s.id, {
        [key]: String(until),
        ...Object.fromEntries(over.map(([k]) => [k, null])),
      }),
    ),
    s.id,
  );
  if (said.asks[key] !== until) throw odd();
  return { until, ends };
}
/// The one request whose address ends in `fields=id,appProperties`: the check with a real account blocks it by that.
const CLOSE = 'id,appProperties';
/// Say that a store is being emptied, with the token that was announced (`ask`). `refused`: it certainly did not take
/// effect. After no answer, or an error of the server, that is unknown.
export async function closeStore(
  id: string,
  ends: number,
): Promise<{ refused?: DriveError; unknown?: DriveError }> {
  let unknown: DriveError | undefined;
  for (let n = 0; ; n++) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), CLOSE_MS);
    try {
      if (tokenEnds() !== ends)
        throw new DriveError('auth', 'Sign in with Google to continue.');
      const said = await once(
        ...amend(id, { closing: '1' }, CLOSE),
        stop.signal,
      );
      if (!(await changed(said, id)).closing) throw odd();
      return {};
    } catch (e) {
      if (!(e instanceof DriveError)) throw e;
      if (e.kind === 'server' || e.kind === 'offline') unknown = e;
      if (e.retryable && n < MAX_TRIES - 1) await sleep(backoffMs(n));
      else return unknown ? { unknown } : { refused: e };
    } finally {
      clearTimeout(timer);
    }
  }
}
/// The id of the account that is signed in, and nothing else of it. Asked for only while a "Delete everything" is
/// unfinished: a store that is not found is gone only when this is its account.
export async function account(): Promise<string> {
  const j = (await (
    await call('GET', `${API_URL}/about?fields=user(permissionId)`)
  ).json()) as { user?: { permissionId?: string } };
  const id = j.user?.permissionId;
  if (!id) throw odd();
  return id;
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
