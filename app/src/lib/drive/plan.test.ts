// The model of "Deletes and the cloud" (docs/architecture.md) without the app: `plan` on three devices and two Google
// accounts, with other devices and the person acting between any two requests, and requests that fail before or after
// they took effect. `driverandom.test.ts` runs the same kind of sequences on the app itself.
import { describe, expect, it } from 'vitest';
import {
  choose,
  keyOf,
  leaveStore,
  plan,
  reconcile,
  untold,
  type DriveFile,
  type DriveMark,
  type Entries,
  type HereItem,
  type Kind,
  type Listing,
} from './plan';

const SEEDS = Number(process.env.SEEDS ?? 150);
const FROM = Number(process.env.FROM ?? 1);
const STEPS = Number(process.env.STEPS ?? 60);

function random(seed: number) {
  return (n: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

interface Row {
  root: string;
  alone: boolean;
  link: boolean;
  damaged: boolean;
}
interface Goal {
  id: string;
  n: number;
  hash: string;
}
interface Drive {
  files: Map<string, DriveFile>;
  marks: DriveMark[];
  stores: Map<string, { closing: boolean }>;
}
interface Device {
  name: string;
  rows: Map<string, Row>;
  blobs: Map<string, number>;
  goal: Goal | null;
  gone: Set<string>;
  entries: Entries;
  account: string | null;
  allowSwitch: boolean;
  store?: string;
  wiping: boolean;
  keep: boolean;
  op: Generator<string, void> | null;
  opName: string;
}
interface Backup {
  rows: { id: string; row: Row; blob?: number }[];
  goal: Goal | null;
}
class Stop extends Error {}

function world(seed: number) {
  const pick = random(seed);
  const log: string[] = [];
  let next = 0;
  const uid = (p: string) => `${p}${String(++next).padStart(4, '0')}`;
  const drives: Record<string, Drive> = {};
  for (const a of ['X', 'Y'])
    drives[a] = { files: new Map(), marks: [], stores: new Map() };
  const devices: Device[] = ['A', 'B', 'C'].map((name) => ({
    name,
    rows: new Map(),
    blobs: new Map(),
    goal: null,
    gone: new Set(),
    entries: {},
    account: null,
    allowSwitch: false,
    wiping: false,
    keep: true,
    op: null,
    opName: '',
  }));

  // --- what the person did, to judge the result by
  const rootOf = new Map<string, string>();
  const everInDrive = new Set<string>();
  const audioMade = new Set<string>();
  const rowFree = new Set<string>(); // sessions the person deleted, by any means that ends them
  const audioFree = new Set<string>();
  const deleted = new Set<string>(); // keys deleted for good
  const takenOut = new Map<string, Set<string>>(); // account -> keys taken out and not chosen again
  /// "Delete everything" empties Drive with its marks: a device that had not heard of a delete by then keeps its copy.
  /// It never goes back to Drive unless chosen there again.
  const wiped = new Set<string>();
  const wentTo = new Map<string, Set<string>>();
  const lapsed = (key: string) =>
    [key, key.replace('recording/', 'progress/')].some((k) =>
      [...(wentTo.get(k) ?? [])].some((s) => wiped.has(s)),
    );
  const goalsFree = new Set<string>();
  const goalsMade = new Set<string>();
  for (const a of ['X', 'Y']) takenOut.set(a, new Set());

  // --- Drive
  let writes = 0;
  const list = (d: Drive): Listing => ({
    files: [...d.files.values()].map((f) => ({ ...f })),
    marks: d.marks.map((m) => ({ ...m })),
  });
  const create = (d: Drive, f: DriveFile) => {
    writes++;
    d.files.set(f.file, { ...f });
    const key = keyOf(f.kind, f.id);
    everInDrive.add(key);
    for (const s of d.stores.keys())
      wentTo.set(key, (wentTo.get(key) ?? new Set()).add(s));
  };

  // --- one device
  const items = (v: Device): HereItem[] =>
    [...new Set([...v.rows.keys(), ...v.blobs.keys()])].map((id) => {
      const r = v.rows.get(id);
      return {
        id,
        row: !!r,
        readable: !!r && !r.damaged,
        root: r?.root ?? id,
        hash: `${r?.root ?? id}${r?.alone ? '-alone' : ''}`,
        alone: !!r?.alone,
        link: !!r?.link,
        blob: v.blobs.get(id),
      };
    });
  const forget = (v: Device, kind: Kind, id: string) => {
    if (kind === 'goal') {
      if (v.goal?.id === id) v.goal = null;
      v.gone.add(keyOf('goal', id));
      return;
    }
    const r = v.rows.get(id);
    v.blobs.delete(id);
    v.gone.add(keyOf('recording', id));
    if (kind === 'progress' || r?.alone) {
      v.rows.delete(id);
      v.gone.add(keyOf('progress', id));
    } else if (r) r.link = false;
  };
  const renew = (v: Device, id: string) => {
    const c = uid('s');
    rootOf.set(c, rootOf.get(id)!);
    v.rows.set(c, v.rows.get(id)!);
    v.blobs.set(c, v.blobs.get(id)!);
    audioMade.add(c);
    renamed.set(id, c);
    v.rows.delete(id);
    v.blobs.delete(id);
  };
  const renamed = new Map<string, string>();

  /// Every `yield` is one request: others act before it, and it may fail before or after it took effect.
  function* finishWipe(d: Drive): Generator<string, void> {
    for (;;) {
      yield 'list';
      if (![...d.stores.values()].some((s) => s.closing)) return;
      const files = [...d.files.keys()];
      const last = !files.length && !d.marks.length;
      const ids = last ? [...d.stores.keys()] : files;
      for (const f of ids) {
        yield 'delete';
        writes++;
        if (last) d.stores.delete(f);
        else d.files.delete(f);
        yield 'done';
      }
      if (!last) d.marks.length = 0;
    }
  }
  function* open(v: Device, d: Drive): Generator<string, void> {
    yield 'list';
    if ([...d.stores.values()].some((s) => s.closing)) {
      yield* finishWipe(d);
      if (v.wiping) {
        v.wiping = false;
        v.account = null;
        v.store = undefined;
        v.entries = leaveStore(v.entries);
        throw new Stop('wiped');
      }
    }
    if (v.store && !d.stores.has(v.store)) {
      if (!v.allowSwitch) throw new Stop('account');
      v.store = undefined;
      v.entries = leaveStore(v.entries);
    }
    if (!v.store) {
      if (!d.stores.size) {
        const s = uid('store');
        yield 'create store';
        writes++;
        d.stores.set(s, { closing: false });
        yield 'done';
        v.store = s;
      } else v.store = [...d.stores.keys()].sort()[0];
    }
    v.allowSwitch = false;
  }
  /// Chosen again on a device that never heard of the delete, after "Delete everything" took the mark away.
  const chooseAgain = (v: Device, key: string) => {
    for (const a of ['X', 'Y']) takenOut.get(a)!.delete(key);
    if (lapsed(key)) deleted.delete(key);
  };
  const setEntry = (
    v: Device,
    key: string,
    f: (e: Entries[string]) => void,
  ) => {
    const e = { ...(v.entries[key] ?? { stores: [] }) };
    f(e);
    v.entries[key] = e;
  };
  function* sync(v: Device): Generator<string, void> {
    const d = drives[v.account!];
    yield* open(v, d);
    for (let round = 0; ; round++) {
      yield 'list';
      if (!d.stores.has(v.store!) || d.stores.get(v.store!)!.closing)
        throw new Stop('account');
      const seen = list(d);
      v.entries = reconcile(v.entries, seen, v.gone, [...d.stores.keys()]);
      const steps = plan(
        {
          items: items(v),
          goal: v.goal,
          gone: v.gone,
          entries: v.entries,
          allowAudio: v.keep,
        },
        seen,
        [...d.stores.keys()],
      );
      if (!steps.length) return;
      if (round > 8)
        throw new Error(`does not settle: ${JSON.stringify(steps)}`);
      for (const s of steps) yield* carry(v, d, s);
    }
  }
  function* carry(v: Device, d: Drive, s: ReturnType<typeof plan>[number]) {
    if (s.do === 'forget') forget(v, s.kind, s.id);
    else if (s.do === 'drop') {
      if (s.kind === 'goal') {
        if (v.goal?.id === s.id) v.goal = null;
        goalsFree.add(s.id); // another goal took its place
      } else {
        v.rows.delete(s.id);
        v.blobs.delete(s.id);
      }
    } else if (s.do === 'renew') {
      if (v.rows.has(s.id) && v.blobs.has(s.id)) renew(v, s.id);
    } else if (s.do === 'link' || s.do === 'unlink') {
      const r = v.rows.get(s.id);
      if (!r || v.gone.has(keyOf('recording', s.id))) return;
      if (s.do === 'link') r.link = true;
      else if (!v.blobs.has(s.id)) {
        r.link = false;
        if (r.alone) v.rows.delete(s.id);
      }
    } else if (s.do === 'mark') {
      yield 'mark';
      writes++;
      d.marks.push({ of: s.of, id: s.id, why: s.why, gone: s.gone });
      yield 'done';
    } else if (s.do === 'erase') {
      yield 'erase';
      writes++;
      d.files.delete(s.file);
      yield 'done';
    } else if (s.do === 'fetch') {
      yield 'get';
      const f = d.files.get(s.from.file);
      if (!f) throw new Stop('404');
      const before = v.goal;
      yield 'got';
      if (v.gone.has(keyOf(f.kind, f.id))) return;
      if (f.kind === 'goal') {
        if (v.goal !== before) return;
        if (before && before.id !== f.id) goalsFree.add(before.id); // one goal at a time
        v.goal = { id: f.id, n: f.n, hash: f.hash };
        return;
      }
      const old = v.rows.get(f.id);
      if (old && !old.damaged) return;
      v.rows.set(f.id, {
        root: f.root,
        alone: f.alone,
        damaged: false,
        link:
          !v.gone.has(keyOf('recording', f.id)) &&
          (v.blobs.has(f.id) || s.link !== null),
      });
    } else if (s.do === 'send') {
      const key = keyOf(s.kind, s.id);
      const r = v.rows.get(s.id);
      const g = v.goal;
      if (s.kind === 'goal' ? g?.id !== s.id : !r || r.damaged) return;
      if (s.kind === 'recording' && !v.blobs.has(s.id)) return;
      const file = s.file ?? uid('f');
      setEntry(v, key, (e) => {
        e.want = true;
        e.file = file;
        e.unsure = 'sent';
        if (!e.stores.includes(v.store!)) e.stores = [...e.stores, v.store!];
      });
      const size = v.blobs.get(s.id) ?? 0;
      yield 'create';
      create(d, {
        file,
        kind: s.kind,
        id: s.id,
        root: r?.root ?? s.id,
        hash:
          s.kind === 'goal' ? g!.hash : `${r!.root}${r!.alone ? '-alone' : ''}`,
        n: s.kind === 'goal' ? g!.n : 0,
        size: s.kind === 'recording' ? size : 1,
        alone: !!r?.alone && s.kind === 'progress',
      });
      yield 'created';
      yield 'read back';
      if (v.entries[key]?.file === file)
        setEntry(v, key, (e) => delete e.unsure);
    } else if (s.do === 'check') {
      yield 'check';
      if (!d.files.has(s.file)) throw new Stop('404');
      const key = keyOf(s.kind, s.id);
      if (v.entries[key]?.file === s.file)
        setEntry(v, key, (e) => delete e.unsure);
    } else if (s.do === 'release') {
      v.blobs.delete(s.id);
    } else if (s.do === 'write-goal') {
      const g = v.goal;
      const f = d.files.get(s.file);
      if (!g || f?.id !== g.id) return;
      yield 'write';
      const now = d.files.get(s.file);
      if (!now) throw new Stop('404');
      writes++;
      now.n = g.n;
      now.hash = g.hash;
      yield 'done';
    }
  }
  function* takeOut(v: Device, which: (f: DriveFile) => boolean) {
    const d = drives[v.account!];
    yield* open(v, d);
    yield 'list';
    for (const f of [...d.files.values()].filter(which)) {
      yield 'mark';
      takenOut.get(v.account!)!.add(keyOf(f.kind, f.id));
      if (f.kind === 'recording') freeAudioOf(f.id);
      if (
        devices.some((x) => x.rows.get(f.id)?.alone) ||
        [...d.files.values()].some((x) => x.id === f.id && x.alone)
      )
        rowFree.add(f.id);
      writes++;
      d.marks.push({ of: f.kind, id: f.id, why: 'removed', gone: f.file });
      yield 'done';
      yield 'erase';
      writes++;
      d.files.delete(f.file);
      yield 'done';
    }
  }
  function* wipe(v: Device): Generator<string, void> {
    const d = drives[v.account!];
    yield* open(v, d);
    yield 'close store';
    const all = [...d.files.values()];
    for (const s of d.stores.values()) s.closing = true;
    writes++;
    for (const f of all) {
      const key = keyOf(f.kind, f.id);
      // chosen on another device, and still waiting there: that goes up later
      const waits = devices.some(
        (x) => x !== v && x.entries[key]?.want && !x.entries[key].file,
      );
      if (!waits) takenOut.get(v.account!)!.add(key);
      if (f.kind === 'recording') audioFree.add(f.id);
      if (f.kind === 'progress') rowFree.add(f.id);
      if (f.kind === 'goal') goalsFree.add(f.id);
    }
    for (const s of d.stores.keys()) wiped.add(s);
    yield 'closed';
    wipeHere(v);
    v.wiping = true;
    yield* finishWipe(d);
    v.wiping = false;
    v.account = null;
    v.store = undefined;
  }
  const wipeHere = (v: Device) => {
    for (const id of v.rows.keys()) rowFree.add(id);
    for (const id of v.blobs.keys()) audioFree.add(id);
    if (v.goal) goalsFree.add(v.goal.id);
    v.rows.clear();
    v.blobs.clear();
    v.goal = null;
    v.entries = untold(
      v.entries,
      v.gone,
      v.account ? [...drives[v.account].stores.keys()] : [],
    );
    v.gone = new Set([...v.gone].filter((k) => v.entries[k]?.stores.length));
  };
  const freeAudioOf = (id: string) => {
    if (!devices.some((x) => x.blobs.has(id))) audioFree.add(id);
  };

  const present = (id: string) =>
    devices.some((v) => v.rows.has(id)) ||
    Object.values(drives).some((d) =>
      [...d.files.values()].some((f) => f.kind === 'progress' && f.id === id),
    );
  /// `stays`: not counting a Drive that is being emptied.
  const audible = (id: string, stays = false) =>
    devices.some((v) => v.blobs.has(id)) ||
    Object.values(drives).some(
      (d) =>
        !(stays && [...d.stores.values()].some((s) => s.closing)) &&
        [...d.files.values()].some(
          (f) =>
            f.kind === 'recording' &&
            f.id === id &&
            !d.marks.some((m) => m.gone === f.file),
        ),
    );
  /// Still there, deleted by the person, or given up for its twin that was in Drive.
  const kept = (
    id: string,
    is: (id: string) => boolean,
    free: Set<string>,
    kind: Kind,
  ): boolean =>
    [...rootOf].some(
      ([k, root]) =>
        root === rootOf.get(id) &&
        (k === id ||
          everInDrive.has(keyOf(kind, k)) ||
          renamed.get(id) === k) &&
        (is(k) || free.has(k)),
    );
  const nothingLost = () => {
    for (const id of rootOf.keys())
      expect(
        kept(id, present, rowFree, 'progress'),
        `${log.join('; ')}\nsession ${id} is lost`,
      ).toBe(true);
    for (const id of audioMade)
      expect(
        kept(
          id,
          (k) => audible(k),
          new Set([...audioFree, ...rowFree]),
          'recording',
        ),
        `${log.join('; ')}\nrecording ${id} is lost`,
      ).toBe(true);
  };

  // --- what the person can do
  const backups: Backup[] = [];
  const healthy = (v: Device) =>
    [...v.rows].filter(([, r]) => !r.damaged).map(([id]) => id);
  const one = <T,>(l: T[]) => l[pick(l.length)];
  const actions: Record<string, (v: Device) => boolean | void> = {
    save(v) {
      const id = uid('s');
      const audio = !!pick(3);
      const alone = audio && !pick(4);
      const drive = !!pick(4);
      rootOf.set(id, id);
      v.rows.set(id, { root: id, alone, link: audio, damaged: false });
      if (audio) {
        v.blobs.set(id, 100 + next);
        audioMade.add(id);
      }
      if (drive) {
        v.entries[keyOf('progress', id)] = choose(undefined);
        if (audio) v.entries[keyOf('recording', id)] = choose(undefined);
      }
      log.push(
        `saves ${id}${audio ? '+audio' : ''}${alone ? ' alone' : ''}${drive ? ' for Drive' : ''}`,
      );
    },
    deleteSession(v) {
      if (!v.rows.size) return false;
      const id = one([...v.rows.keys()]);
      log.push(`deletes session ${id}`);
      forget(v, 'progress', id);
      rowFree.add(id);
      audioFree.add(id);
      deleted.add(keyOf('progress', id));
      deleted.add(keyOf('recording', id));
    },
    deleteRecording(v) {
      const l = [...v.rows].filter(([, r]) => r.link).map(([id]) => id);
      if (!l.length) return false;
      const id = one(l);
      log.push(`deletes recording ${id}`);
      if (v.rows.get(id)!.alone) {
        rowFree.add(id);
        deleted.add(keyOf('progress', id));
      }
      forget(v, 'recording', id);
      audioFree.add(id);
      deleted.add(keyOf('recording', id));
    },
    deleteBlobs(v) {
      if (!v.blobs.size) return false;
      log.push('deletes the recordings on this device');
      for (const id of [...v.blobs.keys()]) {
        const r = v.rows.get(id);
        const up = v.entries[keyOf('recording', id)]?.up;
        v.blobs.delete(id);
        if (!audible(id, true)) audioFree.add(id);
        if (!r || up) continue;
        if (r.alone) {
          v.rows.delete(id);
          rowFree.add(id);
        } else r.link = false;
      }
    },
    export(v) {
      const audio = !!pick(3);
      log.push(`exports ${backups.length}${audio ? ' with recordings' : ''}`);
      backups.push({
        rows: healthy(v)
          .filter((id) => !v.rows.get(id)!.alone || (audio && v.blobs.has(id)))
          .map((id) => ({
            id,
            row: { ...v.rows.get(id)!, link: audio && v.blobs.has(id) },
            blob: audio ? v.blobs.get(id) : undefined,
          })),
        goal: v.goal,
      });
    },
    import(v) {
      if (!backups.length) return false;
      const n = pick(backups.length);
      log.push(`imports ${n}`);
      for (const { id, row, blob } of backups[n].rows) {
        const own = v.rows.get(id);
        if (own?.damaged) {
          const b = v.gone.has(keyOf('recording', id))
            ? undefined
            : (v.blobs.get(id) ?? blob);
          if (row.alone && b === undefined) continue;
          v.rows.set(id, {
            ...row,
            link:
              b !== undefined ||
              (!v.gone.has(keyOf('recording', id)) &&
                !!v.entries[keyOf('recording', id)]?.up),
          });
          if (b !== undefined) v.blobs.set(id, b);
          continue;
        }
        const roots = [...v.rows.values()]
          .filter((r) => !r.damaged)
          .map((r) => r.root);
        if (own || roots.includes(row.root)) continue;
        const c = uid('s');
        rootOf.set(c, row.root);
        v.rows.set(c, { ...row });
        if (blob !== undefined) {
          v.blobs.set(c, blob);
          audioMade.add(c);
        }
      }
      const g = backups[n].goal;
      if (g && !v.goal) {
        v.goal = { id: uid('g'), n: 0, hash: g.hash };
        goalsMade.add(v.goal.id);
      }
    },
    damage(v) {
      if (pick(3) || !v.rows.size) return false;
      const id = one([...v.rows.keys()]);
      const up = Object.values(drives).some((d) =>
        [...d.files.values()].some((f) => f.kind === 'progress' && f.id === id),
      );
      if (!up) return false;
      log.push(`has a damaged row ${id}`);
      v.rows.get(id)!.damaged = true;
      if (pick(2)) v.rows.get(id)!.link = false;
    },
    move(v) {
      log.push('presses Move');
      for (const id of healthy(v)) {
        const p = keyOf('progress', id);
        const r = keyOf('recording', id);
        chooseAgain(v, p);
        if (v.blobs.has(id)) chooseAgain(v, r);
        if (!v.entries[p]?.up) v.entries[p] = choose(v.entries[p]);
        if (v.blobs.has(id)) v.entries[r] = choose(v.entries[r], true);
      }
      if (v.goal) {
        const k = keyOf('goal', v.goal.id);
        v.entries[k] = choose(v.entries[k]);
        chooseAgain(v, k);
      }
      if (v.account && !v.op) start(v, 'sync', sync(v));
    },
    setGoal(v) {
      const n = (v.goal?.n ?? 0) + 1;
      v.goal = { id: v.goal?.id ?? uid('g'), n, hash: uid('h') };
      goalsMade.add(v.goal.id);
      const k = keyOf('goal', v.goal.id);
      if (v.entries[k]) v.entries[k] = choose(v.entries[k]);
      chooseAgain(v, k);
      log.push(`sets goal ${v.goal.id} n${n}`);
    },
    deleteGoal(v) {
      if (!v.goal) return false;
      log.push(`deletes goal ${v.goal.id}`);
      goalsFree.add(v.goal.id);
      deleted.add(keyOf('goal', v.goal.id));
      forget(v, 'goal', v.goal.id);
    },
    keepRecordings(v) {
      v.keep = !v.keep;
      log.push(`Keep recordings ${v.keep ? 'on' : 'off'}`);
    },
    signIn(v) {
      if (v.op || v.account) return false;
      v.account = pick(3) ? 'X' : 'Y';
      log.push(`signs in to ${v.account}`);
      start(v, 'sync', sync(v));
    },
    signOut(v) {
      if (v.op || !v.account) return false;
      v.account = null;
      v.allowSwitch = true;
      log.push('signs out');
    },
    sync(v) {
      if (v.op || !v.account) return false;
      log.push('starts a sync');
      start(v, 'sync', sync(v));
    },
    takeOutOne(v) {
      if (v.op || !v.account) return false;
      const l = [...drives[v.account].files.values()].filter(
        (f) => f.kind !== 'goal',
      );
      if (!l.length) return false;
      const f = one(l);
      log.push(`deletes ${f.kind} ${f.id} from Drive only`);
      start(
        v,
        'take out',
        takeOut(
          v,
          (x) =>
            x.id === f.id &&
            (x.kind === f.kind || (f.kind === 'recording' && x.alone)),
        ),
      );
    },
    takeOutRecordings(v) {
      if (v.op || !v.account || pick(3)) return false;
      log.push('deletes the recordings in Drive');
      start(
        v,
        'take out',
        takeOut(v, (x) => x.kind === 'recording' || x.alone),
      );
    },
    wipe(v) {
      if (v.op || pick(4)) return false;
      log.push('deletes everything');
      if (v.account) start(v, 'wipe', wipe(v));
      else wipeHere(v);
    },
  };
  const start = (v: Device, name: string, op: Generator<string, void>) => {
    v.op = op;
    v.opName = name;
  };
  const advance = (v: Device) => {
    if (!pick(25)) {
      log.push(`${v.name}: ${v.opName} is cut off`);
      v.op = null;
      return;
    }
    try {
      const r = v.op!.next();
      if (r.done) {
        log.push(`${v.name}: ${v.opName} ends`);
        v.op = null;
      } else if (process.env.TRACE) log.push(`${v.name}: ${r.value}`);
    } catch (e) {
      if (!(e instanceof Stop)) throw e;
      log.push(`${v.name}: ${v.opName} stops (${e.message})`);
      v.op = null;
    }
  };

  const run = () => {
    const names = Object.keys(actions);
    for (let i = 0; i < STEPS; i++) {
      const v = one(devices);
      const at = log.length;
      const name = one(names);
      const line = log.length;
      if (actions[name](v) !== false && log.length > at)
        log[line] = `${v.name} ${log[line]}`;
      for (let k = pick(12); k > 0; k--) {
        const busy = devices.filter((x) => x.op);
        if (!busy.length) break;
        advance(one(busy));
        nothingLost();
      }
      nothingLost();
    }
  };
  const finish = (v: Device) => {
    while (v.op)
      try {
        if (v.op.next().done) v.op = null;
      } catch (e) {
        if (!(e instanceof Stop)) throw e;
        v.op = null;
      }
  };
  const settle = () => {
    for (const v of devices) finish(v);
    const visit = (account: string) => {
      for (const v of devices)
        for (let again = 0; again < 2; again++) {
          v.account = account;
          v.allowSwitch = true;
          start(v, 'sync', sync(v));
          finish(v);
        }
    };
    log.push('everyone syncs with both accounts');
    for (let i = 0; i < 4; i++) for (const a of ['X', 'Y']) visit(a);
    nothingLost();
    const say = (t: string) => `${log.join('; ')}\n${t}`;
    for (const key of deleted) {
      if (lapsed(key)) continue;
      for (const [a, d] of Object.entries(drives))
        for (const f of d.files.values())
          expect(keyOf(f.kind, f.id), say(`deleted, in Drive ${a}`)).not.toBe(
            key,
          );
      for (const v of devices) {
        const id = key.slice(key.indexOf('/') + 1);
        const here = key.startsWith('goal/')
          ? v.goal?.id === id
          : key.startsWith('progress/')
            ? v.rows.has(id)
            : v.blobs.has(id) || v.rows.get(id)?.link;
        expect(!!here, say(`deleted, on ${v.name}: ${key}`)).toBe(false);
      }
    }
    for (const [a, keys] of takenOut)
      for (const f of drives[a].files.values())
        expect(
          [...keys],
          say(`taken out of ${a}, and there again`),
        ).not.toContain(keyOf(f.kind, f.id));
    for (const v of devices)
      for (const [id, r] of v.rows)
        expect(r.damaged, say(`still damaged on ${v.name}: ${id}`)).toBe(
          r.damaged && !anywhere(id),
        );
    const alive = [...goalsMade].filter((id) => !goalsFree.has(id));
    if (alive.length)
      expect(
        devices.some((v) => v.goal) ||
          Object.values(drives).some((d) =>
            [...d.files.values()].some((f) => f.kind === 'goal'),
          ),
        say(`no goal left of ${alive}`),
      ).toBe(true);
    // nothing moves any more
    for (const a of ['X', 'Y']) {
      visit(a);
      const before = writes;
      const rows = JSON.stringify(
        devices.map((v) => [[...v.rows], [...v.blobs], v.goal]),
      );
      visit(a);
      expect(writes - before, say(`${a} is written again`)).toBe(0);
      expect(
        JSON.stringify(devices.map((v) => [[...v.rows], [...v.blobs], v.goal])),
        say(`devices change again on ${a}`),
      ).toBe(rows);
    }
  };
  const anywhere = (id: string) =>
    Object.values(drives).some((d) =>
      [...d.files.values()].some((f) => f.kind === 'progress' && f.id === id),
    );
  return { run, settle };
}

describe('the model', () => {
  it.each(Array.from({ length: SEEDS }, (_, i) => FROM + i))(
    'seed %i: nothing is lost, a delete is final, and syncing settles',
    (seed) => {
      const w = world(seed);
      w.run();
      w.settle();
    },
  );
});
