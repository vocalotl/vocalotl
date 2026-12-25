// A small Drive v3 client over `fetch` (no Google library). Everything lives in the app's hidden folder
// (`spaces=appDataFolder`). Design: docs/design/drive-security-review.md section 3.9.
//   - One Drive file per item and per mark (`plan.ts`), told apart by its `appProperties`. An item is really deleted, never
//     overwritten: Drive keeps older versions of a file's content for a while, but `files.delete` is permanent.
//   - Files are created with an id from `files.generateIds`, so a retry after a timeout answers 409 and never makes a
//     duplicate.
//   - Rate limits and server errors are retried with truncated exponential backoff.
import { API_URL, UPLOAD_URL } from './config';
import { DriveError } from './errors';
import { bearer, dropToken } from './gis';
import type { DriveFile, DriveMark, Kind, Listing } from './plan';

/// The file that tells one Drive store from another. `closing`: "Delete everything" was confirmed and is under way.
export interface StoreFile {
  file: string;
  storeId: string;
  closing: boolean;
}
export interface Folder extends Listing {
  stores: StoreFile[];
  /// The ids of every file in the folder, whatever it is.
  all: string[];
}

export const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const FIELDS = 'id,size,appProperties';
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

const VERSION = '2';
type Props = Record<string, string>;
interface RawFile {
  id?: string;
  size?: string;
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
    if (isId(p.storeId))
      into.stores.push({
        file: f.id,
        storeId: p.storeId,
        closing: p.closing === '1',
      });
  } else if (!isId(p.id)) return;
  else if (p.kind === 'mark') {
    if (
      isKind(p.of) &&
      (p.why === 'deleted' ||
        p.why === 'copy' ||
        (p.why === 'removed' && p.gone))
    )
      into.marks.push({ of: p.of, id: p.id, why: p.why, gone: p.gone });
  } else if (isKind(p.kind))
    into.files.push({
      file: f.id,
      kind: p.kind,
      id: p.id,
      size: count(f.size),
      root: isId(p.root) ? p.root : p.id,
      hash: p.hash ?? '',
      n: count(p.n),
      alone: p.alone === '1',
      rate: count(p.rate),
    });
}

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
export async function listAll(): Promise<Folder> {
  const out: Folder = { files: [], marks: [], stores: [], all: [] };
  for (const f of await listFiles()) {
    if (f.id) out.all.push(f.id);
    read(f, out);
  }
  return out;
}

export async function generateId(): Promise<string> {
  const q = new URLSearchParams({ count: '1', space: 'appDataFolder' });
  const j = (await (
    await call('GET', `${API_URL}/files/generateIds?${q}`)
  ).json()) as { ids?: string[] };
  const id = j.ids?.[0];
  if (!id) throw new DriveError('other', 'Google Drive gave no file id.');
  return id;
}

/// What a new file is.
export type FileProps =
  | ({ kind: Kind } & Pick<DriveFile, 'id' | 'hash'> &
      Partial<Pick<DriveFile, 'root' | 'n' | 'alone' | 'rate'>>)
  | ({ kind: 'mark' } & DriveMark)
  | { kind: 'store'; storeId: string };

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

/// Leave a small file that says something: a mark, or the name of the store.
export async function note(
  p: Extract<FileProps, { kind: 'mark' | 'store' }>,
): Promise<void> {
  const file = await generateId();
  await upload(file, p, new TextEncoder().encode('{}')).catch((e) => {
    if (!(e instanceof DriveError && e.kind === 'exists')) throw e;
  });
}

/// Say that this store is being emptied. One request: it holds for every device, or not at all.
export async function closeStore(file: string): Promise<void> {
  await call(
    'PATCH',
    `${API_URL}/files/${file}?fields=id`,
    JSON.stringify({ appProperties: { closing: '1' } }),
    { 'Content-Type': 'application/json; charset=UTF-8' },
  );
}

export const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.byteLength === b.byteLength && a.every((x, i) => x === b[i]);
