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
  /// Present when the recording is stored on this device (object store `audio`, same id).
  audio?: { rate: number; samples: number; bytes: number };
}

/// A recording kept without its results (Keep recordings on, Keep progress off): a minimal row in the `sessions`
/// store so the recording can be listed and deleted. It has no measurements; `listSessions` leaves it out, so no
/// list, chart or export ever meets a session without a result. `listRecordingOnly` lists these rows.
export interface RecordingOnlyRow {
  id: string;
  createdAt: string;
  source: 'microphone' | 'file';
  fileName?: string;
  device: Session['device'];
  appVersion: string;
  recordingOnly: true;
  durationS: number;
  audio: { rate: number; samples: number; bytes: number };
}
export type StoredRow = Session | RecordingOnlyRow;
export const isRecordingOnly = (r: StoredRow): r is RecordingOnlyRow =>
  'recordingOnly' in r && r.recordingOnly === true;

/// The stored recording: mono 16 kHz Int16 (`pcm.ts`).
export interface AudioRecord {
  id: string;
  rate: number;
  pcm: Int16Array;
}

/// What the person did on purpose to an item (`progress/<id>` or `recording/<id>`) that a sync has to act on. A sync
/// deletes from the cloud only what such a record names (docs/architecture.md, "Deletes and the cloud").
export interface Mark {
  key: string;
  /// `delete`: they deleted it here. `restore`: they brought it back from a backup file.
  op: 'delete' | 'restore';
  at: number;
}
export type MarkKind = 'progress' | 'recording';
export const markKey = (kind: MarkKind, id: string) => `${kind}/${id}`;
let lastStamp = 0;
/// The time, never the same twice: a delete and a restore made one after the other stay in order.
export const stamp = () => (lastStamp = Math.max(Date.now(), lastStamp + 1));
const mark = (op: Mark['op'], kind: MarkKind, id: string): Mark => ({
  key: markKey(kind, id),
  op,
  at: stamp(),
});

interface Schema extends DBSchema {
  sessions: { key: string; value: StoredRow; indexes: { 'by-date': string } };
  audio: { key: string; value: AudioRecord };
  marks: { key: string; value: Mark };
}

export const DB_VERSION = 3;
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
      if (!d.objectStoreNames.contains('marks'))
        d.createObjectStore('marks', { keyPath: 'key' });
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
/// The person deletes a session and its recording. The delete is recorded with the removal, for the cloud to follow.
export async function deleteSession(id: string) {
  const d = await db();
  const tx = d.transaction(['sessions', 'audio', 'marks'], 'readwrite');
  await Promise.all([
    tx.objectStore('sessions').delete(id),
    tx.objectStore('audio').delete(id),
    tx.objectStore('marks').put(mark('delete', 'progress', id)),
    tx.objectStore('marks').put(mark('delete', 'recording', id)),
    tx.done,
  ]);
  announceSessionsChanged();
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

/// The person deletes one session's recording; its numbers stay. Recorded, like `deleteSession`.
export async function deleteAudio(id: string) {
  const d = await db();
  const tx = d.transaction(['sessions', 'audio', 'marks'], 'readwrite');
  const marks = tx.objectStore('marks');
  const s = await tx.objectStore('sessions').get(id);
  if (s && isRecordingOnly(s)) {
    await tx.objectStore('sessions').delete(id); // nothing else is left of it
    await marks.put(mark('delete', 'progress', id));
  } else if (s?.audio)
    await tx.objectStore('sessions').put({ ...s, audio: undefined });
  await marks.put(mark('delete', 'recording', id));
  await Promise.all([tx.objectStore('audio').delete(id), tx.done]);
  announceSessionsChanged();
}

/// Whether the cloud may hold a session's recording too (set by the cloud destination).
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
    if (!here.has(s.id) || heldElsewhere(s.id)) continue;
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

/// Import: an item already stored is kept as it is, unless it is damaged: then the file's one takes its place.
/// Returns how many were added or repaired.
export async function importSessions(
  sessions: Session[],
  recordings: AudioRecord[] = [],
  recordingOnly: RecordingOnlyRow[] = [],
): Promise<number> {
  const d = await db();
  const byId = new Map(recordings.map((r) => [r.id, r]));
  let added = 0;
  // recordings kept without results come back as they were, when their audio is in the file
  for (const row of recordingOnly) {
    const r = byId.get(row.id);
    const old = await d.get('sessions', row.id);
    if (!r || (old && !isDamaged(old))) continue;
    try {
      const tx = d.transaction(['sessions', 'audio', 'marks'], 'readwrite');
      await Promise.all([
        tx.objectStore('sessions').put(row),
        tx.objectStore('audio').put(r),
        tx.objectStore('marks').put(mark('restore', 'progress', row.id)),
        tx.objectStore('marks').put(mark('restore', 'recording', row.id)),
        tx.done,
      ]);
      added++;
    } catch {
      /* quota: skipped */
    }
  }
  for (const s of sessions) {
    const old = await d.get('sessions', s.id);
    if (old && !isDamaged(old)) continue;
    // a damaged item's own recording stays with it when the file brings none
    const r = byId.get(s.id) ?? (old && (await d.get('audio', s.id)));
    if (r) {
      const meta = {
        rate: r.rate,
        samples: r.pcm.length,
        bytes: r.pcm.byteLength,
      };
      try {
        const tx = d.transaction(['sessions', 'audio', 'marks'], 'readwrite');
        await Promise.all([
          tx.objectStore('sessions').put({ ...s, audio: meta }),
          tx.objectStore('audio').put(r),
          tx.objectStore('marks').put(mark('restore', 'progress', s.id)),
          tx.objectStore('marks').put(mark('restore', 'recording', s.id)),
          tx.done,
        ]);
        added++;
        continue;
      } catch {
        /* quota: import the numbers without the recording */
      }
    }
    const tx = d.transaction(['sessions', 'marks'], 'readwrite');
    await Promise.all([
      tx.objectStore('sessions').put({ ...s, audio: undefined }),
      tx.objectStore('marks').put(mark('restore', 'progress', s.id)),
      tx.done,
    ]);
    added++;
  }
  announceSessionsChanged();
  return added;
}
