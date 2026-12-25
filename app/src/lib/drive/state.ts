// What this browser remembers about Google Drive sync. Nothing here is a secret: no token, no account name, no
// address. The key is listed in `reset.ts` ("Delete everything" removes it).
import type { Entries, Entry } from './plan';

export const DRIVE_STATE_KEY = 'vocalotl-drive';

export interface DriveState {
  /// Signed in at least once and not signed out since.
  linked: boolean;
  /// Signed out on purpose: the next sign-in shows the account chooser and may switch account.
  signedOut: boolean;
  /// Set by a sign-in that follows a sign-out: the first sync may adopt a different account.
  allowSwitch: boolean;
  /// The id of this app folder's `store.json`, to notice a different Google account.
  storeId?: string;
  /// "Delete everything" was confirmed and is not finished: which store is to be emptied, and, until this browser is
  /// empty, when it was confirmed.
  wiping?: { store: string; here?: string };
  items: Entries;
  /// "Keep here" was chosen on the move offer.
  moveDeclined: boolean;
  lastSyncAt?: number;
  lastError?: { kind: string; message: string };
  /// Goals that changed on both sides (the Drive copy was kept), until the notice is read.
  lastConflicts: number;
}

export const emptyState = (): DriveState => ({
  linked: false,
  signedOut: false,
  allowSwitch: false,
  items: {},
  moveDeclined: false,
  lastConflicts: 0,
});

export const KEY_RE = /^(progress|recording|goal)\/[A-Za-z0-9_-]{1,64}$/;
function parseEntry(v: unknown): Entry | null {
  const x = v as Partial<Record<keyof Entry, unknown>> | null;
  if (typeof x !== 'object' || x === null || !Array.isArray(x.stores))
    return null;
  return {
    stores: x.stores.filter((t): t is string => typeof t === 'string'),
    ...(x.want === true ? { want: true } : {}),
    ...(x.explicit === true ? { explicit: true } : {}),
    ...(typeof x.file === 'string' ? { file: x.file } : {}),
    ...(x.up === true ? { up: true } : {}),
    ...(x.unsure === true ? { unsure: true } : {}),
    ...(typeof x.agreed === 'string' ? { agreed: x.agreed } : {}),
  };
}

export function parseState(text: string | null): DriveState {
  const s = emptyState();
  if (!text) return s;
  try {
    const o = JSON.parse(text) as Record<string, unknown>;
    if (typeof o !== 'object' || o === null) return s;
    const b = (k: 'linked' | 'signedOut' | 'allowSwitch' | 'moveDeclined') => {
      if (typeof o[k] === 'boolean') s[k] = o[k] as boolean;
    };
    b('linked');
    b('signedOut');
    b('allowSwitch');
    b('moveDeclined');
    const w = o.wiping as { store?: unknown; here?: unknown } | undefined;
    if (typeof w?.store === 'string')
      s.wiping = {
        store: w.store,
        ...(typeof w.here === 'string' ? { here: w.here } : {}),
      };
    if (typeof o.storeId === 'string') s.storeId = o.storeId;
    if (typeof o.lastSyncAt === 'number') s.lastSyncAt = o.lastSyncAt;
    if (typeof o.lastConflicts === 'number') s.lastConflicts = o.lastConflicts;
    const e = o.lastError as { kind?: unknown; message?: unknown } | undefined;
    if (e && typeof e.kind === 'string' && typeof e.message === 'string')
      s.lastError = { kind: e.kind, message: e.message };
    if (typeof o.items === 'object' && o.items)
      for (const [k, v] of Object.entries(o.items)) {
        const e = parseEntry(v);
        if (e && KEY_RE.test(k)) s.items[k] = e;
      }
  } catch {
    /* damaged: start empty */
  }
  return s;
}

export function loadDriveState(): DriveState {
  try {
    return parseState(localStorage.getItem(DRIVE_STATE_KEY));
  } catch {
    return emptyState();
  }
}

export function saveDriveState(s: DriveState) {
  try {
    localStorage.setItem(DRIVE_STATE_KEY, JSON.stringify(s));
  } catch {
    /* blocked: the state lasts until the page closes only */
  }
}

/// Read, change, write.
export function updateDriveState(f: (s: DriveState) => void): DriveState {
  const s = loadDriveState();
  f(s);
  saveDriveState(s);
  return s;
}

export function clearDriveState() {
  try {
    localStorage.removeItem(DRIVE_STATE_KEY);
  } catch {
    /* blocked */
  }
}

/// A cheap fingerprint of a string (cyrb53), to tell whether a stored row changed. Not a security feature.
export function fingerprint(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
