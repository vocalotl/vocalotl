// Everything Vocalotl itself stores in this browser, and the full reset. Other sites' data is never touched: only the
// names listed here are removed. When a new key or database is added anywhere in the app, add it to OWNED_STORAGE
// (reset.test.ts fails if the app code uses a vocalotl-* name that is not listed).
import { announceSessionsChanged } from './crosstab';
import { THEME_KEY } from '../design/theme';
import { MIC_KEY } from './micpref';
import { clearGoal, GOAL_KEY, goneGoals, loadGoal } from './goal';
import { STORAGE_SETTINGS_KEY } from './storageSettings';
import { PERCEPTION_KEY } from './perceptionSetting';
import { PASSAGE_KEY } from './passages';
import { untold } from './drive/plan';
import {
  clearDriveState,
  DRIVE_STATE_KEY,
  emptyState,
  loadDriveState,
  saveDriveState,
} from './drive/state';
import { countDamaged, db, listRecordingOnly, listSessions } from './storage';

/// Name of the listening-audit database (the dev-only #/listen page, lib/listen.ts); kept here so a reset still empties ratings of an earlier session without shipping the page.
export const LISTEN_DB = 'vocalotl-listening';

export const OWNED_STORAGE = {
  /// localStorage keys: the goal (what to work on), theme, chosen microphone id, storage settings, the text last read, Drive sync state
  /// (no token: that lives in memory only).
  localStorage: [
    GOAL_KEY,
    THEME_KEY,
    MIC_KEY,
    STORAGE_SETTINGS_KEY,
    DRIVE_STATE_KEY,
    PERCEPTION_KEY,
    PASSAGE_KEY,
  ],
  /// IndexedDB databases and the object stores in them.
  indexedDB: {
    vocalotl: ['sessions', 'audio', 'gone'],
    [LISTEN_DB]: ['state'],
  } as Record<string, string[]>,
  /// Not used by Vocalotl, listed so that a reader sees they were checked: no cookies, sessionStorage, Cache API,
  /// service worker or OPFS.
  unused: ['cookies', 'sessionStorage', 'Cache API', 'service worker', 'OPFS'],
} as const;

/// What a reset would remove, for the confirmation text.
export async function ownedSummary(): Promise<{
  sessions: number;
  /// Recordings in the browser, with or without a result.
  recordings: number;
  localKeys: string[];
  listening: boolean;
}> {
  const localKeys: string[] = [];
  try {
    // The storage settings alone are not data to delete (they are removed with everything else, but never block "no data").
    for (const k of OWNED_STORAGE.localStorage)
      if (
        k !== STORAGE_SETTINGS_KEY &&
        k !== DRIVE_STATE_KEY &&
        k !== PERCEPTION_KEY &&
        k !== PASSAGE_KEY &&
        localStorage.getItem(k) !== null &&
        !(k === GOAL_KEY && !loadGoal() && goneGoals().length) // only the ids of removed goals
      )
        localKeys.push(k);
  } catch {
    /* storage blocked: nothing to remove there */
  }
  return {
    sessions: (await listSessions()).length + (await countDamaged()),
    recordings: await (await db()).count('audio'),
    localKeys,
    listening: await listeningHasData(),
  };
}

async function listeningHasData(): Promise<boolean> {
  try {
    const dbs = (await indexedDB.databases?.()) ?? [];
    if (!dbs.some((d) => d.name === LISTEN_DB)) return false;
    return await new Promise<boolean>((ok) => {
      const open = indexedDB.open(LISTEN_DB);
      open.onerror = () => ok(false);
      open.onsuccess = () => {
        const d = open.result;
        if (!d.objectStoreNames.contains('state')) {
          d.close();
          return ok(false);
        }
        const c = d.transaction('state').objectStore('state').count();
        c.onsuccess = () => {
          d.close();
          ok(c.result > 0);
        };
        c.onerror = () => {
          d.close();
          ok(false);
        };
      };
    });
  } catch {
    return false;
  }
}

/// Empty every object store of one database that exists. Clearing (not deleting the database) works while another
/// open tab holds a connection. An absent database is not created.
async function clearDatabase(name: string): Promise<void> {
  const dbs = (await indexedDB.databases?.()) ?? [{ name }];
  if (!dbs.some((d) => d.name === name)) return;
  await new Promise<void>((ok, fail) => {
    const open = indexedDB.open(name);
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const d = open.result;
      d.onversionchange = () => d.close();
      const stores = Array.from(d.objectStoreNames);
      if (!stores.length) {
        d.close();
        return ok();
      }
      const tx = d.transaction(stores, 'readwrite');
      for (const s of stores) tx.objectStore(s).clear();
      tx.oncomplete = () => {
        d.close();
        ok();
      };
      tx.onerror = tx.onabort = () => {
        d.close();
        fail(tx.error);
      };
    };
  });
}

/// Remove every Vocalotl-owned piece of data from this browser. Returns how many sessions were removed. What stays: that
/// Drive is to be emptied too, and the ids of deleted items that another Drive store has yet to hear of (not those in
/// `emptied`), or they would come back. `until`: this was confirmed then; what was saved later stays.
export async function deleteAllVocalotlData(
  emptied: string[] = [],
  until?: string,
): Promise<number> {
  const later = new Set(
    until
      ? [...(await listSessions()), ...(await listRecordingOnly())]
          .filter((r) => r.createdAt > until)
          .map((r) => r.id)
      : [],
  );
  const n =
    (await listSessions()).filter((s) => !later.has(s.id)).length +
    (await countDamaged());
  const d = await db();
  const goals = goneGoals();
  const gone = new Set([
    ...(await d.getAllKeys('gone')),
    ...goals.map((id) => `goal/${id}`),
  ]);
  const { items: entries, ...drive } = loadDriveState();
  const items = untold(entries, gone, emptied);
  const keep = (key: string) => key in items;
  const tx = d.transaction(['sessions', 'audio', 'gone'], 'readwrite');
  const rows = [
    ...(await tx.objectStore('sessions').getAllKeys()),
    ...(await tx.objectStore('audio').getAllKeys()),
  ].filter((id) => !later.has(id));
  await Promise.all([
    ...rows.map((id) => tx.objectStore('sessions').delete(id)),
    ...rows.map((id) => tx.objectStore('audio').delete(id)),
    ...[...gone]
      .filter((key) => !keep(key))
      .map((key) => tx.objectStore('gone').delete(key)),
    tx.done,
  ]);
  await clearDatabase(LISTEN_DB);
  try {
    for (const k of OWNED_STORAGE.localStorage)
      if (k !== DRIVE_STATE_KEY) localStorage.removeItem(k);
  } catch {
    /* storage blocked */
  }
  clearGoal(goals.filter((id) => keep(`goal/${id}`)));
  // going on with Drive needs what it was linked to
  if (drive.wiping)
    saveDriveState({ ...drive, items, wiping: { store: drive.wiping.store } });
  else if (Object.keys(items).length)
    saveDriveState({ ...emptyState(), items });
  else clearDriveState();
  announceSessionsChanged();
  return n;
}
