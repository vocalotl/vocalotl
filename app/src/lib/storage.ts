// Local storage of sessions in IndexedDB, with JSON export and import. Everything stays on this device.
import { announceSessionsChanged } from './crosstab';
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AnalysisResult } from './analysis';
import type { CheckReport } from './dsp';
import { fromBase64, STORE_RATE, toBase64 } from './pcm';
import { validateRecording, validateRow } from './drive/validate';
import { parseGoal, type Goal } from './goal';
import type { PassageId } from './passages';

export const EXPORT_FORMAT = 'vocalotl-sessions/1';

export interface Session {
  id: string;
  /// The session this one was restored from: an import makes a copy under a new id (`importSessions`).
  origin?: string;
  createdAt: string;
  source: 'microphone' | 'file';
  fileName?: string;
  /// The text that was read (`passages.ts`). Sessions of different texts are not compared (`change.ts`).
  passage: PassageId;
  device: {
    userAgent: string;
    label?: string;
    settings?: Record<string, unknown>;
    sampleRate: number;
  };
  /// Check at the start of the session (microphone only).
  sessionCheck?: CheckReport;
  result: AnalysisResult;
  appVersion: string;
  /// Measurement method that produced `result` (`method.ts`): provenance.
  methodVersion: number;
  /// Present when there is a recording, on this device (object store `audio`, by session id) or in the cloud.
  audio?: AudioMeta;
}
/// `id`: the recording's own id, where it is not the session's: a session whose recording was deleted can get another one
/// from an import, and a recording stays the same one when its session goes on under another id.
export interface AudioMeta {
  rate: number;
  samples: number;
  bytes: number;
  id?: string;
}

/// A recording kept without its results (Keep recordings on, Keep progress off): a minimal row in the `sessions`
/// store so the recording can be listed and deleted. It has no measurements; `listSessions` leaves it out, so no
/// list, chart or export ever meets a session without a result. `listRecordingOnly` lists these rows.
export interface RecordingOnlyRow {
  id: string;
  origin?: string;
  createdAt: string;
  source: 'microphone' | 'file';
  fileName?: string;
  device: Session['device'];
  appVersion: string;
  recordingOnly: true;
  durationS: number;
  audio: AudioMeta;
}
export type StoredRow = Session | RecordingOnlyRow;
export const isRecordingOnly = (r: StoredRow): r is RecordingOnlyRow =>
  'recordingOnly' in r && r.recordingOnly === true;

/// A session and its copies share this id.
export const rootOf = (r: StoredRow) => r.origin ?? r.id;

/// The stored recording: mono 16 kHz Int16 (`pcm.ts`). `id` is the session's, `rec` the recording's own where it differs.
export interface AudioRecord {
  id: string;
  rec?: string;
  rate: number;
  pcm: Int16Array;
}
/// The id of a session's recording.
export const recordingOf = (
  id: string,
  row?: StoredRow,
  blob?: AudioRecord,
): string => blob?.rec ?? (blob ? id : (row?.audio?.id ?? id));
/// The saved rows and which recordings are here, read together. A readable row knows the size of its recording; only
/// without one the recording itself is read, because together they can be large.
export async function stored() {
  const tx = (await db()).transaction(['sessions', 'audio', 'gone']);
  const audio = tx.objectStore('audio');
  const [rows, held, gone] = await Promise.all([
    tx.objectStore('sessions').getAll(),
    audio.getAllKeys(),
    tx.objectStore('gone').getAllKeys(),
  ]);
  const saved = new Map(rows.map((r) => [r.id, r]));
  const blobs = new Map<string, { rec: string; size: number }>();
  for (const id of held) {
    const r = saved.get(id);
    if (r?.audio && !isDamaged(r))
      blobs.set(id, { rec: recordingOf(id, r), size: r.audio.bytes });
    else {
      const a = (await audio.get(id))!;
      blobs.set(id, {
        rec: recordingOf(id, undefined, a),
        size: a.pcm.byteLength,
      });
    }
  }
  await tx.done;
  return { saved, blobs, gone };
}
/// Give a recording its id: nothing is written where it is the session's.
export const named = (session: string, rec: string) =>
  rec === session ? {} : { id: rec };

/// The id of an item the person deleted (`progress/<id>` or `recording/<id>`). It never comes back under this id, and
/// Drive hears of it (docs/architecture.md, "Deletes and the cloud").
export interface Gone {
  key: string;
}
export const goneKey = (kind: 'progress' | 'recording', id: string) =>
  `${kind}/${id}`;

interface Schema extends DBSchema {
  sessions: { key: string; value: StoredRow; indexes: { 'by-date': string } };
  audio: { key: string; value: AudioRecord };
  gone: { key: string; value: Gone };
}

export const DB_VERSION = 4;
let dbp: Promise<IDBPDatabase<Schema>> | null = null;
export function db(name = 'vocalotl') {
  if (dbp) return dbp;
  // The version never goes down: a browser holding a higher version refuses to open a lower one (VersionError), and
  // nothing saves. Browsers already hold version 2 or later; the stores are created only where missing.
  const p = openDB<Schema>(name, DB_VERSION, {
    upgrade(d) {
      if (!d.objectStoreNames.contains('sessions'))
        d.createObjectStore('sessions', { keyPath: 'id' }).createIndex(
          'by-date',
          'createdAt',
        );
      if (!d.objectStoreNames.contains('audio'))
        d.createObjectStore('audio', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('gone'))
        d.createObjectStore('gone', { keyPath: 'key' });
    },
    // Another tab needs a newer version: let it, and open again next time.
    blocking() {
      if (dbp === p) resetDb();
    },
    // The browser closed the connection (WebKit does when its storage process restarts): open again next time.
    terminated() {
      if (dbp === p) dbp = null;
    },
  });
  dbp = p;
  p.catch(() => {
    if (dbp === p) dbp = null; // a failed open is not cached: the next call tries again
  });
  return p;
}
/// Forget the opened connection (and close it); the next `db()` opens a fresh one. Also a test hook.
export function resetDb() {
  const old = dbp;
  dbp = null;
  old?.then((d) => d.close()).catch(() => {});
}

/// Run `f` on the database; if it fails for any reason but a full disk, run it once more on a fresh connection.
/// iOS Safari loses an open connection when WebKit's storage process restarts (memory pressure during a long take,
/// or a tab left in the background): the old connection then throws InvalidStateError or UnknownError on every call
/// until the page is reloaded. Every `f` here is a single idempotent request, so a second try is safe.
export async function withDb<T>(
  f: (d: IDBPDatabase<Schema>) => Promise<T>,
): Promise<T> {
  try {
    return await f(await db());
  } catch (e) {
    if ((e as Error)?.name === 'QuotaExceededError') throw e;
    resetDb();
    return f(await db());
  }
}

export async function saveSession(s: StoredRow) {
  await withDb((d) => d.put('sessions', s));
  announceSessionsChanged();
}
/// Store one recording (16 kHz Int16), keyed by its session id.
export async function saveAudio(id: string, pcm: Int16Array) {
  await withDb((d) => d.put('audio', { id, rate: STORE_RATE, pcm }));
}
/** A saved row this app cannot read (`parseSaved.ts`): it stays where it is until deleted or repaired, and no screen,
 *  export or sync uses it. */
export function isDamaged(row: StoredRow): boolean {
  try {
    validateRow(row);
    return false;
  } catch {
    return true;
  }
}
/** Every row of the store itself: the date index leaves out a row without a date. */
async function storedRows(): Promise<StoredRow[]> {
  return withDb((d) => d.getAll('sessions'));
}
/** The readable rows, newest first. */
async function allRows(): Promise<StoredRow[]> {
  return (await storedRows())
    .filter((r) => !isDamaged(r))
    .sort((a, b) =>
      a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0,
    )
    .reverse();
}
/** How many saved items are damaged. */
export async function countDamaged(): Promise<number> {
  return (await storedRows()).filter(isDamaged).length;
}
/// Every measured session, newest first (recordings kept without results are not sessions: `listRecordingOnly`).
export async function listSessions(): Promise<Session[]> {
  return (await allRows()).filter((r): r is Session => !isRecordingOnly(r));
}
export async function listRecordingOnly(): Promise<RecordingOnlyRow[]> {
  return (await allRows()).filter(isRecordingOnly);
}

/// The recording of the take on screen when it is not stored (Keep recordings off, or Delete just pressed): memory only,
/// gone when the page closes. `loadAudio` looks here first, so the player works the same.
export const memoryAudio = new Map<string, AudioRecord>();
const deleteListeners = new Set<() => void>();
/// Called after the person deleted a session or a recording (the Drive destination syncs then).
export const onDelete = (f: () => void) => {
  deleteListeners.add(f);
  return () => deleteListeners.delete(f);
};

/// Remove a session with its recording, or only the recording (`only`: if it is still this one), for good: the id is
/// remembered in the same transaction. A recording kept without results leaves nothing behind.
export async function forgetItem(
  kind: 'progress' | 'recording',
  id: string,
  only?: string,
) {
  const d = await db();
  const tx = d.transaction(['sessions', 'audio', 'gone'], 'readwrite');
  const sessions = tx.objectStore('sessions');
  const audio = tx.objectStore('audio');
  const gone = tx.objectStore('gone');
  const row = await sessions.get(id);
  const rec = recordingOf(id, row, await audio.get(id));
  if (only === undefined || only === rec) {
    await gone.put({ key: goneKey('recording', rec) });
    if (kind === 'progress' || (row && isRecordingOnly(row))) {
      await sessions.delete(id);
      await gone.put({ key: goneKey('progress', id) });
    } else if (row?.audio) await sessions.put({ ...row, audio: undefined });
    await audio.delete(id);
  }
  await tx.done;
  announceSessionsChanged();
}
/// The person deletes a session and its recording.
export async function deleteSession(id: string) {
  await forgetItem('progress', id);
  for (const f of deleteListeners) f();
}

/// Save a session with its recording. If the browser refuses the recording (quota), the session is saved without it;
/// the result says which happened.
export async function saveSessionWithAudio(
  s: Session,
  pcm: Int16Array | null,
): Promise<{ audioSaved: boolean }> {
  if (pcm) {
    const withAudio: Session = {
      ...s,
      audio: { rate: STORE_RATE, samples: pcm.length, bytes: pcm.byteLength },
    };
    try {
      const d = await db();
      const tx = d.transaction(['sessions', 'audio'], 'readwrite');
      await Promise.all([
        tx.objectStore('sessions').put(withAudio),
        tx.objectStore('audio').put({ id: s.id, rate: STORE_RATE, pcm }),
        tx.done,
      ]);
      void requestPersistence();
      announceSessionsChanged();
      return { audioSaved: true };
    } catch {
      /* quota or a blocked store: keep the numbers without the recording */
    }
  }
  await saveSession({ ...s, audio: undefined });
  return { audioSaved: false };
}

/// A recording that lives in the cloud and not in this browser is fetched by this hook (set by the cloud destination).
let remoteAudio: ((id: string) => Promise<AudioRecord | null>) | null = null;
export function setRemoteAudio(f: (id: string) => Promise<AudioRecord | null>) {
  remoteAudio = f;
}
/// The session says it has a recording but this browser holds none: it is in the cloud.
export async function isRemoteAudio(id: string): Promise<boolean> {
  if (!remoteAudio || memoryAudio.has(id)) return false;
  const d = await db();
  return !!(await d.get('sessions', id))?.audio && !(await d.get('audio', id));
}

export async function loadAudio(id: string): Promise<AudioRecord | null> {
  const m = memoryAudio.get(id);
  if (m) return m;
  return (
    (await withDb((d) => d.get('audio', id))) ??
    (await remoteAudio?.(id)) ??
    null
  );
}

/// The person deletes one session's recording; its numbers stay.
export async function deleteAudio(id: string) {
  await forgetItem('recording', id);
  for (const f of deleteListeners) f();
}

/// Whether the cloud holds a recording too (set by the cloud destination).
let heldElsewhere: (id: string) => boolean = () => false;
export function setHeldElsewhere(f: (id: string) => boolean) {
  heldElsewhere = f;
}
/// Delete every recording in this browser; the sessions' numbers stay. Nothing is recorded, so nothing is deleted in
/// the cloud: a recording it holds keeps its link, and one that is only there is left alone. Returns how many were
/// deleted.
export async function deleteAllAudio(): Promise<number> {
  const d = await db();
  const tx = d.transaction(['sessions', 'audio'], 'readwrite');
  const here = new Set(await tx.objectStore('audio').getAllKeys());
  const store = tx.objectStore('sessions');
  for (const s of await store.getAll())
    if (!here.has(s.id) || heldElsewhere(s.audio?.id ?? s.id)) continue;
    else if (isRecordingOnly(s)) await store.delete(s.id);
    else if (s.audio) await store.put({ ...s, audio: undefined });
  await Promise.all([tx.objectStore('audio').clear(), tx.done]);
  announceSessionsChanged();
  return here.size;
}

/// What this browser holds: counts and sizes from IndexedDB, and the browser's own estimate for the whole site
/// (`navigator.storage.estimate`, absent in some browsers).
export interface StorageStats {
  sessions: number;
  /// Recordings stored in this browser, whatever their row is like.
  recordings: number;
  /// Recordings a readable item points at that are not in this browser (moved to Drive).
  elsewhere: number;
  /// How many of the recordings are kept without results.
  recordingOnly: number;
  sessionBytes: number;
  recordingBytes: number;
  usage?: number;
  quota?: number;
  persisted?: boolean;
}
export async function storageStats(): Promise<StorageStats> {
  const all = await listSessions();
  const alone = await listRecordingOnly();
  const here = new Set<string>();
  let recordingBytes = 0;
  // one at a time: the recordings together can be large
  const tx = (await db()).transaction('audio');
  for (let c = await tx.store.openCursor(); c; c = await c.continue()) {
    here.add(c.value.id);
    recordingBytes += c.value.pcm.byteLength;
  }
  const sessionBytes = new Blob([
    JSON.stringify(all.map((s) => ({ ...s, audio: undefined }))),
  ]).size;
  const out: StorageStats = {
    sessions: all.length,
    recordings: here.size,
    elsewhere: [...all, ...alone].filter(
      (s) => s.audio && !here.has(s.id),
    ).length,
    recordingOnly: alone.filter((r) => here.has(r.id)).length,
    sessionBytes,
    recordingBytes,
  };
  try {
    const e = await navigator.storage?.estimate?.();
    if (e) {
      out.usage = e.usage;
      out.quota = e.quota;
    }
    out.persisted = await navigator.storage?.persisted?.();
  } catch {
    /* not supported: only the IndexedDB numbers are shown */
  }
  return out;
}

/// Ask the browser not to evict our storage; best effort, nothing happens where unsupported.
export async function requestPersistence() {
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* ignore */
  }
}

export function newId(): string {
  return crypto.randomUUID();
}

/// Recordings in an export file (optional field `recordings`, id -> 16 kHz Int16 as base64); files without it,
/// including every file exported before audio was stored, stay valid.
export interface ExportedRecording {
  rate: number;
  pcm16: string;
}

/// `recordingOnly`: recordings kept without results (`RecordingOnlyRow`); they are written, with their audio, only
/// when `recordings` is given, because without the audio there is nothing of them to keep.
export function exportJson(
  sessions: Session[],
  recordings?: AudioRecord[],
  recordingOnly: RecordingOnlyRow[] = [],
  goal: Goal | null = null,
): string {
  const out: Record<string, unknown> = {
    format: EXPORT_FORMAT,
    exportedAt: new Date().toISOString(),
    sessions: sessions.map((s) =>
      recordings?.some((r) => r.id === s.id) ? s : { ...s, audio: undefined },
    ),
  };
  const alone = recordings ? recordingOnly : [];
  if (alone.length) out.recordingOnly = alone;
  if (goal) out.goal = goal;
  if (recordings?.length)
    out.recordings = Object.fromEntries(
      recordings.map((r) => [
        r.id,
        { rate: r.rate, pcm16: toBase64(r.pcm) } satisfies ExportedRecording,
      ]),
    );
  return JSON.stringify(out, null, 1);
}

export async function listAudio(): Promise<AudioRecord[]> {
  return (await db()).getAll('audio');
}

/// Parse and validate an export file; throws a message fit to show the user.
export function parseExport(text: string): Session[] {
  return parseExportFull(text).sessions;
}

export function parseExportFull(text: string): {
  sessions: Session[];
  recordings: AudioRecord[];
  recordingOnly: RecordingOnlyRow[];
  /** The goal in the file, checked field by field; null when there is none or it is not a valid goal. */
  goal: Goal | null;
} {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    throw new Error('This file is not a valid export (it is not JSON).');
  }
  const o = v as { format?: string; sessions?: unknown };
  if (o?.format !== EXPORT_FORMAT || !Array.isArray(o.sessions))
    throw new Error('This file is not a vocalotl export.');
  // An export file is untrusted input, and what is imported can be uploaded to a cloud account later: every row is checked
  // and only its known fields are kept (docs/design/drive-security-review.md section 3.10).
  const checked: Session[] = [];
  for (const s of o.sessions as Session[]) {
    if (
      typeof s?.id !== 'string' ||
      typeof s.createdAt !== 'string' ||
      typeof s.result?.cues?.scale !== 'number'
    ) {
      throw new Error('The export file is damaged (a session is incomplete).');
    }
    if (typeof s.methodVersion !== 'number')
      throw new Error(
        'This export has sessions without a method version, so it cannot be imported. Nothing was changed.',
      );
    try {
      checked.push(validateRow(s) as Session);
    } catch {
      throw new Error('The export file is damaged (a session is not valid).');
    }
  }
  const rec = (v as { recordings?: Record<string, ExportedRecording> })
    .recordings;
  const recordings: AudioRecord[] = [];
  if (rec && typeof rec === 'object')
    for (const [id, r] of Object.entries(rec)) {
      if (typeof r?.pcm16 !== 'string' || typeof r.rate !== 'number')
        throw new Error(
          'The export file is damaged (a recording is incomplete).',
        );
      const rec1 = { id, rate: r.rate, pcm: fromBase64(r.pcm16) };
      validateRecording(rec1);
      recordings.push(rec1);
    }
  const alone = (v as { recordingOnly?: unknown }).recordingOnly;
  const recordingOnly = (Array.isArray(alone) ? alone : []).flatMap((r) => {
    if (r?.recordingOnly !== true) return [];
    try {
      return [validateRow(r) as RecordingOnlyRow];
    } catch {
      return [];
    }
  });
  return {
    sessions: checked,
    recordings,
    recordingOnly,
    goal: parseGoal((v as { goal?: unknown }).goal),
  };
}

/// Import: an item stored here, or a copy of it, is kept as it is, and gets its recording back if it has none. A damaged
/// one is replaced by the file's. Any other is added as a copy. What is added has a new id: the one in the file may have
/// been deleted, here or on another device. Returns how many were added or repaired.
export async function importSessions(
  sessions: Session[],
  recordings: AudioRecord[] = [],
  recordingOnly: RecordingOnlyRow[] = [],
): Promise<number> {
  const d = await db();
  const byId = new Map(recordings.map((r) => [r.id, r]));
  const here = new Map<string, string>();
  const damaged = new Set<string>();
  for (const r of await d.getAll('sessions'))
    if (isDamaged(r)) damaged.add(r.id);
    else here.set(rootOf(r), r.id).set(r.id, r.id);
  let added = 0;
  for (const s of [...recordingOnly, ...sessions]) {
    const audio = byId.get(s.id);
    const known = here.get(s.id) ?? here.get(rootOf(s));
    if (known !== undefined) {
      if (audio && (await addRow(known, null, audio))) added++;
      continue;
    }
    const id = damaged.has(s.id) ? s.id : newId();
    const row = id === s.id ? s : { ...s, id, origin: rootOf(s) };
    if (!(await addRow(id, row, audio))) continue;
    here.set(s.id, id).set(rootOf(s), id);
    added++;
  }
  announceSessionsChanged();
  return added;
}

/// Put one imported row, or `null`: only its recording, to the row that is here. A recording that is here stays; one from
/// the file gets an id of its own. Without space for the recording the row comes alone. False: nothing was added.
async function addRow(
  id: string,
  row: StoredRow | null,
  r?: AudioRecord,
): Promise<boolean> {
  const tx = (await db()).transaction(['sessions', 'audio'], 'readwrite');
  const sessions = tx.objectStore('sessions');
  const audio = tx.objectStore('audio');
  try {
    const old = await audio.get(id);
    const was = await sessions.get(id);
    const now = row ?? was;
    const blob =
      old ??
      (r && { id, rate: r.rate, pcm: r.pcm, ...(was && { rec: newId() }) });
    const linked = !!now?.audio && heldElsewhere(recordingOf(id, now));
    const skip = !now || (row ? isRecordingOnly(row) && !blob : old || linked);
    if (!skip) {
      await sessions.put({
        ...now,
        audio: blob && {
          rate: blob.rate,
          samples: blob.pcm.length,
          bytes: blob.pcm.byteLength,
          ...named(id, recordingOf(id, undefined, blob)),
        },
      } as StoredRow);
      if (!old && blob) await audio.put(blob);
    }
    await tx.done;
    return !skip;
  } catch (e) {
    await tx.done.catch(() => {});
    if (!r) throw e;
    return !!row && addRow(id, row);
  }
}
