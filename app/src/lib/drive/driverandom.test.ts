// The app itself on three devices: random sequences with the real sync, storage and import against the fake Google. What
// is there is told by its content, not by its id. The rules: nothing disappears that the person did not delete, what they
// deleted is gone everywhere and stays gone, and what the app says is true. Synthetic data only.
//   FROM=1000 SEEDS=100 STEPS=60 PART=lag npx vitest run src/lib/drive/driverandom.test.ts
import { beforeAll, describe, expect, it } from 'vitest';
import {
  Browsers,
  type Browser,
  type Call,
} from '../../../e2e/support/browsers';
import type { Req } from '../../../e2e/support/fakeGoogle';
import { newGoal, setAim } from '../goal';
import type { Session, StoredRow } from '../storage';
import { mkSession } from '../testkit';

const SEEDS = Number(process.env.SEEDS ?? 16);
const FROM = Number(process.env.FROM ?? 1);
const STEPS = Number(process.env.STEPS ?? 40);
/// core: one account. accounts: two. wipe: "Delete everything" too, often cut off, with the page closed, or with a request
/// that arrives late, at any moment, followed by a cut. late: most closing requests are late, on devices in use. lag: lists that show Drive as it was some writes ago, or skip a file.
const PARTS = ['core', 'accounts', 'wipe', 'lag', 'late'] as const;
type Part = (typeof PARTS)[number];
const partOf = (seed: number) =>
  (process.env.PART as Part | undefined) ?? PARTS[seed % PARTS.length];
const LAG = 3;

function random(seed: number) {
  return (n: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}
type Kind = 'progress' | 'recording';
interface Row {
  is: number;
  rec: string | null;
  bad: boolean;
  alone: boolean;
}
interface Device {
  rows: Map<string, Row>;
  blobs: Map<string, { rec: string; is: number }>;
  goal: string | null;
}
interface File {
  file: string;
  kind: string;
  id: string;
  of: string;
  in: string;
  is: number;
  out: boolean;
}
interface Drive {
  files: File[];
  marks: Record<string, string>[];
  stores: { id: string; closing: boolean }[];
}
interface Confirm {
  store: string | null;
  account: string;
  sessions: Set<string>;
  recordings: Set<string>;
}
interface Place {
  id: string;
  session: string;
  device?: number;
  drive?: string;
  file?: string;
}

const isList = (r: Req) => r.method === 'GET' && r.url.includes('/files?');
const dec = new TextDecoder();
/// What a session is, whatever its id: every one saved here has a pitch of its own.
const contentOf = (r: StoredRow) =>
  'recordingOnly' in r
    ? Date.parse(r.createdAt) % 1e6
    : Math.round((r as Session).result.cues.f0MedianHz);

let w: Browsers;
beforeAll(async () => {
  w = await Browsers.open(['A', 'B', 'C']);
});

async function sequence(seed: number) {
  const part = partOf(seed);
  const accounts = part === 'accounts' ? ['X', 'Y'] : ['X'];
  const wipes = ['wipe', 'accounts', 'late'].includes(part);
  await w.reset();
  w.watch = () => {};
  const pick = random(seed);
  const one = <T>(l: T[]) => l[pick(l.length)];
  const log: string[] = [];
  for (const a of accounts) w.google.drive(a).checksums = seed % 5 !== 0;

  // --- what is there
  const known = new WeakMap<Uint8Array, number>();
  const read = (kind: string, bytes: Uint8Array) => {
    let is = known.get(bytes);
    if (is === undefined) {
      is =
        kind === 'recording'
          ? new Int16Array(bytes.slice().buffer)[0]
          : kind === 'progress'
            ? contentOf(JSON.parse(dec.decode(bytes)))
            : 0;
      known.set(bytes, is);
    }
    return is;
  };
  const driveNow = (a: string): Drive => {
    const all = [...w.google.drive(a).files.values()];
    const of = (kind: string) =>
      all.filter((f) => f.appProperties.kind === kind);
    return {
      marks: of('mark').map((f) => f.appProperties),
      stores: of('store').map((f) => ({
        id: f.id,
        closing: f.appProperties.closing === '1',
      })),
      files: ['progress', 'recording', 'goal'].flatMap((kind) =>
        of(kind).map((f) => ({
          file: f.id,
          kind,
          id: f.appProperties.id,
          of: f.appProperties.of ?? f.appProperties.id,
          in: f.appProperties.in,
          is: read(kind, f.bytes),
          out: !!f.appProperties.out,
        })),
      ),
    };
  };
  const deviceNow = (b: Browser): Promise<Device> =>
    b.run(async (a) => {
      const d = await a.storage.db();
      const rows = await d.getAll('sessions');
      const audio = await d.getAll('audio');
      return {
        rows: new Map(
          rows.map((r) => [
            r.id,
            {
              is: contentOf(r),
              rec: r.audio ? a.storage.recordingOf(r.id, r) : null,
              bad: a.storage.isDamaged(r),
              alone: a.storage.isRecordingOnly(r),
            },
          ]),
        ),
        blobs: new Map(
          audio.map((x) => [x.id, { rec: x.rec ?? x.id, is: x.pcm[0] }]),
        ),
        goal: JSON.stringify(a.goal.loadGoal()),
      };
    });
  let devices: Device[] = [];
  let drives = new Map<string, Drive>();
  const say = (t: string) =>
    [
      `${part} seed ${seed}: ${log.join('; ')}`,
      ...devices.map(
        (d, i) =>
          `${w.all[i].name}: ${JSON.stringify([[...d.rows], [...d.blobs]])}`,
      ),
      ...[...drives].map(([a, d]) => `${a}: ${JSON.stringify(d)}`),
      t,
    ].join('\n');
  const fail = (t: string): never => {
    throw new Error(say(t));
  };

  const driveState = (b: Browser) => b.run((a) => a.state.loadDriveState());

  // --- what the person did
  const deleted = { progress: new Set<string>(), recording: new Set<string>() };
  const goalsDeleted = new Set<string>();
  const into = new Map<string, string>(); // `kind/id` -> the id it goes on under
  const asked = new Set<string>(); // files the person took out of Drive
  const askedItems = new Set<string>(); // and their items
  /// What was on a device when its person confirmed "Delete everything", for each store (or none), until it is finished.
  const confirmed = new Map<number, Confirm[]>();
  const wiping = new Set<number>(); // devices whose person waits for it
  const muted = new Set<number>(); // devices whose recordings were just deleted
  const silent = new Set<number>(); // recordings kept alone that were deleted on their device
  const ownGoal: (string | null)[] = [null, null, null]; // set here, not yet in Drive
  let wiped = false;
  /// Requests are counted. `read`: when a device last asked for a store by its id. `at`: when the closing request of a
  /// token was announced on a store.
  let count = 0;
  const announced = {
    read: new Map<Browser, number>(),
    at: new Map<string, number>(),
  };
  /// Recordings that a device let go of because Drive has them, and when it had last asked for the store.
  const letGo = new Map<number, number>();

  /// The ids an item had, from this one on.
  const later = (kind: Kind, id: string): string[] => {
    const ids: string[] = [];
    for (let x: string | undefined = id; x && !ids.includes(x);) {
      ids.push(x);
      x = into.get(`${kind}/${x}`);
    }
    return ids;
  };
  /// Deleted under this or a later id, or as a copy that became this item.
  const isGone = (kind: Kind, id: string): boolean =>
    later(kind, id).some((x) => deleted[kind].has(x)) ||
    [...deleted[kind]].some((x) => later(kind, x).includes(id));
  const isOut = (kind: Kind, id: string): boolean =>
    later(kind, id).some((x) => askedItems.has(`${kind}/${x}`));
  const gone = (kind: Kind, p: Place) =>
    isGone(kind, p.id) ||
    (kind === 'recording' && isGone('progress', p.session));
  const holders = (
    devs: Device[],
    drvs: Map<string, Drive>,
    kind: Kind,
    is: number,
  ) => {
    const out: Place[] = [];
    devs.forEach((d, device) => {
      if (kind === 'progress')
        for (const [id, r] of d.rows)
          if (r.is === is) out.push({ id, session: id, device });
      if (kind === 'recording')
        for (const [session, b] of d.blobs)
          if (b.is === is) out.push({ id: b.rec, session, device });
    });
    for (const [drive, d] of drvs)
      for (const f of d.files)
        if (f.kind === kind && f.is === is)
          out.push({ id: f.id, session: f.of, drive, file: f.file });
    return out;
  };
  const contents = (devs: Device[], drvs: Map<string, Drive>, kind: Kind) =>
    new Set([
      ...devs.flatMap((d) =>
        [...(kind === 'progress' ? d.rows : d.blobs).values()].map((x) => x.is),
      ),
      ...[...drvs.values()].flatMap((d) =>
        d.files.filter((f) => f.kind === kind).map((f) => f.is),
      ),
    ]);
  const closing = (d: Drive | undefined, store: string) =>
    !d?.stores.some((s) => s.id === store && !s.closing);
  /// Confirmed on this device while this was there, and Drive knows of it.
  const cleared = (kind: Kind, p: Place) =>
    (confirmed.get(p.device!) ?? []).some(
      (c) =>
        (kind === 'progress' ? c.sessions : c.recordings).has(p.id) &&
        (!c.store || closing(driveNow(c.account), c.store)),
    );

  /// Look again and compare: whatever left a place has to be somewhere else, or to have been deleted.
  const look = async (why: string) => {
    const was = { devices, drives };
    const waited = new Set(wiping); // one may end while this looks
    devices = await Promise.all(w.all.map(deviceNow));
    drives = new Map(accounts.map((a) => [a, driveNow(a)]));
    for (const d of drives.values())
      for (const m of d.marks)
        if (m.why === 'copy') into.set(`${m.of}/${m.id}`, m.into);
    for (const kind of ['progress', 'recording'] as const)
      for (const is of contents(was.devices, was.drives, kind)) {
        const now = holders(devices, drives, kind, is);
        const old = holders(was.devices, was.drives, kind, is);
        const left = old.filter(
          (p) =>
            !now.some((q) =>
              p.device === undefined
                ? q.file === p.file
                : q.device === p.device,
            ),
        );
        for (const p of left) {
          if (gone(kind, p)) continue;
          const alone = kind === 'progress' && isOut('recording', p.id);
          if (p.device !== undefined) {
            if (cleared(kind, p)) continue;
            const r = was.devices[p.device].rows.get(p.session);
            if (muted.has(p.device) && (kind === 'recording' || r?.alone))
              continue;
            if (r?.alone && kind === 'progress' && (alone || !r.rec)) continue;
            if (r?.alone && r.rec && gone('recording', { ...p, id: r.rec }))
              continue;
            if (kind === 'progress' && hollow(was.devices[p.device], p.session))
              continue;
            // a device lets go of a copy only for one that stays in Drive
            const there = now.some(
              (q) =>
                q.file &&
                !drives.get(q.drive!)!.files.find((f) => f.file === q.file)!
                  .out,
            );
            if (there && kind === 'recording')
              letGo.set(is, announced.read.get(w.all[p.device]) ?? 0);
            if (there) continue;
            fail(
              `${why}: ${kind} ${is} (${p.id}) left ${w.all[p.device].name}`,
            );
          }
          const f = was.drives
            .get(p.drive!)!
            .files.find((x) => x.file === p.file)!;
          const lost =
            !asked.has(p.file!) &&
            !isOut(kind, p.id) &&
            !alone &&
            !(kind === 'progress' && silent.has(is)) &&
            !closing(was.drives.get(p.drive!), f.in) &&
            !now.length;
          if (lost && !old.some((q) => q !== p && gone(kind, q)))
            fail(`${why}: ${kind} ${is} (${p.id}) left Drive ${p.drive}`);
        }
      }
    devices.forEach((d, i) => {
      if (confirmed.has(i) && d.goal === 'null') ownGoal[i] = null;
      if (d.goal === was.devices[i]?.goal) return;
      const own = ownGoal[i];
      if (!own || d.goal === own) return;
      ownGoal[i] = null;
      const said = w.all[i].run((a) => a.state.loadDriveState().lastConflicts);
      if (d.goal !== 'null' && !said)
        fail(`${why}: the goal of ${w.all[i].name} was replaced silently`);
    });
    for (const d of drives.values())
      for (const f of d.files)
        if (f.kind === 'goal')
          w.all.forEach((b, i) => {
            const own = ownGoal[i];
            if (
              own &&
              b.run((a) => a.state.loadDriveState().items)[
                `goal/${JSON.parse(own).id}`
              ]?.agreed
            )
              ownGoal[i] = null;
          });
    muted.clear();
    for (const i of confirmed.keys()) {
      const open = Object.keys(driveState(w.all[i]).wiping ?? {});
      if (waited.has(i) || wiping.has(i)) continue;
      const left = confirmed
        .get(i)!
        .map((c) => ({ ...c, store: c.store ?? open[0] })) // its first store
        .filter((c) => c.store && open.includes(c.store));
      if (left.length) confirmed.set(i, left);
      else confirmed.delete(i);
    }
  };

  // --- lists that are out of date
  let lagging = part === 'lag';
  if (lagging)
    for (const a of accounts) {
      const d = w.google.drive(a);
      const answer = d.handle.bind(d);
      type Files = typeof d.files;
      const shot = (): Files =>
        new Map(
          [...d.files].map(([k, f]) => [
            k,
            { ...f, appProperties: { ...f.appProperties } },
          ]),
        );
      const past = [shot()];
      let floor = 0;
      d.handle = (r) => {
        if (!isList(r)) {
          const res = answer(r);
          if (r.method !== 'GET') past.push(shot());
          return res;
        }
        if (!lagging) return answer(r);
        floor = Math.max(floor, past.length - 1 - pick(LAG + 1));
        const real = d.files;
        d.files = new Map(past[floor]);
        if (!pick(6) && d.files.size) d.files.delete(one([...d.files.keys()]));
        try {
          return answer(r);
        } finally {
          d.files = real;
        }
      };
    }

  // --- what the person can do
  /// The page is closed and opened again, and the browser works.
  const reopen = async (b: Browser) => {
    delete (b.idb as { databases?: unknown }).databases;
    await w.reopen(b);
    wiping.delete(w.all.indexOf(b));
  };
  const idle = (b: Browser) =>
    !b.busy && !b.app.ui.driveUi.busy && !w.waiting.some((c) => c.by === b);
  const signedIn = (b: Browser) =>
    b.run((a) => a.gis.hasToken()) && driveState(b).linked;
  const doing = new Map<Browser, string>();
  const flagged = new Map<string, Set<string>>(); // store -> what was in it when it was closed
  const emptied = new Set<string>(); // the recordings that were in Drive then
  /// Nothing is left of a recording kept without results that was only in Drive.
  const hollow = (d: Device, id: string) => {
    const { alone, rec } = d.rows.get(id)!;
    return alone && !!rec && emptied.has(rec) && !d.blobs.has(id);
  };
  w.watch = (c: Call) => {
    const body = dec.decode(c.req.body);
    const file = c.req.url.replace(/^.*files\/|\?.*$/g, '');
    if (c.req.method !== 'GET') writes.set(c.by, (writes.get(c.by) ?? 0) + 1);
    count++;
    const account = /tok:(\w+)/.exec(c.req.headers.authorization)![1];
    const token = `${c.req.headers.authorization} ${file}`;
    const d = driveNow(account);
    if (c.req.method === 'GET' && d.stores.some((s) => s.id === file))
      announced.read.set(c.by, count);
    if (body.includes('"asked-') && !announced.at.has(token))
      announced.at.set(token, count);
    if (body.includes('"closing":"1"') && w.google.takes(c.req)) {
      const its = d.files.filter((f) => f.in === file);
      if (!flagged.has(file) && d.stores.some((s) => s.id === file))
        flagged.set(file, new Set(its.map((f) => f.file)));
      for (const f of its) if (f.kind === 'recording') emptied.add(f.id);
      // what a device could know to be in danger is still on a device
      for (const f of its)
        if (
          f.kind === 'recording' &&
          !gone('recording', { id: f.id, session: f.of }) &&
          (letGo.get(f.is) ?? 0) > (announced.at.get(token) ?? Infinity) &&
          !devices.some((x) => [...x.blobs.values()].some((b) => b.is === f.is))
        )
          problems.push(`recording ${f.is} was let go of and is erased`);
    }
    if (
      doing.get(c.by) === 'take out' &&
      body === '{"appProperties":{"out":"removed"}}'
    ) {
      const f = d.files.find((x) => x.file === file);
      asked.add(file);
      if (f) askedItems.add(`${f.kind}/${f.id}`);
    }
  };
  const go = (b: Browser, what: string, f: Parameters<Browser['start']>[0]) => {
    doing.set(b, what);
    b.cut = false;
    b.start(f);
  };
  const writes = new Map<Browser, number>();
  const others = (b: Browser) =>
    [...writes].reduce((sum, [x, k]) => (x === b ? sum : sum + k), 0);
  const disturbed = new Set<Browser>();
  /// What the screen says after a sync, when nothing else happened meanwhile.
  const screen = async (b: Browser, moved: boolean) => {
    await b.run((a) => a.ui.refreshDriveUi());
    const { key } = b.run((a) => a.ui.syncView());
    const { items, wiping: open } = driveState(b);
    const here = await deviceNow(b);
    const there = driveNow(b.account).files.filter((f) => !f.out);
    const has = (kind: string, is: number) =>
      there.some((f) => f.kind === kind && f.is === is);
    const keeps = b.app.settings.storageSettings.keepRecordings;
    if (key === 'ok' && open)
      problems.push(`${b.name} is up to date with an unfinished wipe`);
    for (const [id, r] of here.rows) {
      if (r.bad) continue;
      const blob = here.blobs.get(id);
      const wants = !!items[`progress/${id}`]?.want;
      const alone = r.alone && !!blob && !has('recording', blob.is);
      if (
        (moved || (key === 'ok' && wants && !alone)) &&
        !has('progress', r.is)
      )
        if (!r.alone || blob)
          problems.push(`${b.name}: session ${r.is} is not in Drive`);
      if (
        blob &&
        (moved ||
          (key === 'ok' &&
            keeps &&
            wants &&
            items[`recording/${blob.rec}`]?.want)) &&
        !has('recording', blob.is)
      )
        problems.push(`${b.name}: recording ${blob.is} is not in Drive`);
      if ((await b.run((a) => a.sync.itemSynced(id))) && !has('progress', r.is))
        problems.push(`${b.name}: session ${r.is} is said to be in Drive`);
    }
  };
  /// Sync, and check what the app says of it.
  const syncs =
    (b: Browser, f: Parameters<Browser['start']>[0], move = false) =>
    async (a: Browser['app']) => {
      disturbed.delete(b);
      const before = others(b);
      const said = await f(a);
      const calm = !disturbed.has(b) && !lagging && before === others(b);
      if (calm) await screen(b, move && said === 'done');
      const { storeId, lastError } = driveState(b);
      const its = driveNow(b.account).stores.find((x) => x.id === storeId);
      if (its && lastError?.kind === 'account')
        problems.push(`${b.name} was told of another account`);
      if (its && !its.closing && lastError?.kind === 'emptied')
        problems.push(`${b.name} was told that Drive was emptied`);
    };
  const problems: string[] = [];
  const wipe =
    (b: Browser, i: number, broken: boolean) =>
    async (a: Browser['app']) => {
      if (broken) b.idb.databases = () => Promise.reject(new Error('locked'));
      const had = devices[i];
      const { linked, signedOut, storeId } = driveState(b);
      const { account } = b;
      try {
        const { left } = await a.destination.deleteEverything();
        if (!linked || signedOut) return;
        const d = driveNow(account);
        const old = [...(flagged.get(storeId ?? '') ?? [])];
        if (!left && old.some((id) => d.files.some((f) => f.file === id)))
          problems.push(`${b.name} was told that Drive is empty`);
        if (!left && storeId && d.stores.some((s) => s.id === storeId))
          problems.push(`${b.name} was told that the store is gone`);
        if (left && !driveState(b).wiping)
          problems.push(`${b.name} forgot what is left`);
      } catch (e) {
        const { message, name } = e as Error;
        const open = !!driveState(b).wiping?.[storeId ?? ''];
        if (message === 'locked') {
          if (linked && !signedOut && !driveState(b).wiping)
            problems.push(`${b.name} forgot to empty itself`);
          return;
        }
        const { rows } = await deviceNow(b);
        const before = [...had.rows.keys()].filter((id) => !hollow(had, id));
        const gone = before.filter(
          (id) => !deleted.progress.has(id) && !rows.has(id),
        );
        if (gone.length === before.length && gone.length)
          problems.push(`${b.name} is empty and was told: ${message}`);
        if (name === 'DriveError' && open && message.includes('Nothing'))
          return; // another account: the earlier one stays open
        if (name === 'DriveError' ? open : !driveState(b).wiping)
          problems.push(`${b.name}, note ${open}, was told: ${message}`);
      } finally {
        delete (b.idb as { databases?: unknown }).databases;
        wiping.delete(i);
      }
    };

  const files: string[] = [];
  let n = 0;
  type Act = (
    b: Browser,
    i: number,
  ) => Promise<string | false> | string | false;
  const acts: Record<string, Act> = {
    async save(b) {
      const is = ++n + 100;
      const id = `${pick(2) ? 's' : '0'}${is}`;
      const audio = pick(4) > 0;
      const alone = audio && !pick(6);
      const drive = pick(3) > 0;
      await b.run((a) =>
        a.saving.saveTake(
          { keepRecordings: audio, keepProgress: !alone, destinationId: '' },
          mkSession(id, new Date(1.7e12 + is).toISOString(), {
            f0MedianHz: is,
          }),
          new Int16Array(64).fill(is),
          drive ? a.destination.driveDestination : a.saving.browserDestination,
        ),
      );
      return `save ${id}${audio ? '+a' : ''}${alone ? ' alone' : ''}${drive ? '' : ' here'}`;
    },
    async remove(b, i) {
      const l = [...devices[i].rows];
      if (!l.length) return false;
      const [id, r] = one(l);
      deleted.progress.add(id);
      const rec = devices[i].blobs.get(id)?.rec ?? r.rec;
      if (rec) deleted.recording.add(rec);
      await b.run((a) => a.storage.deleteSession(id));
      return `delete ${id}`;
    },
    async silence(b, i) {
      const l = [...devices[i].rows].filter(([, r]) => r.rec && !r.bad);
      if (!l.length) return false;
      const [id, r] = one(l);
      deleted.recording.add(r.rec!);
      if (r.alone) deleted.progress.add(id);
      await b.run((a) => a.storage.deleteAudio(id));
      return `delete recording ${r.rec} of ${id}`;
    },
    async silenceHere(b, i) {
      if (!devices[i].blobs.size || pick(2)) return false;
      muted.add(i);
      for (const r of devices[i].rows.values()) if (r.alone) silent.add(r.is);
      await b.run((a) => a.storage.deleteAllAudio());
      return 'delete the recordings here';
    },
    async save_file(b) {
      const audio = pick(3) > 0;
      files.push(
        await b.run(async (a) =>
          a.storage.exportJson(
            await a.storage.listSessions(),
            audio ? await a.storage.listAudio() : undefined,
            audio ? await a.storage.listRecordingOnly() : [],
            a.goal.loadGoal(),
          ),
        ),
      );
      return `export ${files.length - 1}${audio ? '+a' : ''}`;
    },
    async open_file(b, i) {
      if (!files.length) return false;
      const k = pick(files.length);
      const other = !pick(5); // edited: the same length, another sound
      const f = b.run((a) => a.storage.parseExportFull(files[k]));
      if (other) for (const r of f.recordings) r.pcm.fill(++n + 100);
      await b.run(async (a) => {
        await a.storage.importSessions(
          f.sessions,
          f.recordings,
          f.recordingOnly,
        );
        if (a.goals.importGoal(f.goal))
          ownGoal[i] = JSON.stringify(a.goal.loadGoal());
      });
      return `import ${k}${other ? ' edited' : ''}`;
    },
    async move(b) {
      if (idle(b) && signedIn(b))
        go(
          b,
          'move',
          syncs(b, (a) => a.destination.moveAllToDrive(), true),
        );
      else await b.run((a) => a.sync.chooseAll());
      return 'move';
    },
    sync(b) {
      if (!idle(b) || !signedIn(b)) return false;
      go(
        b,
        'sync',
        syncs(b, (a) => a.destination.syncNow()),
      );
      return 'sync';
    },
    sign_in(b) {
      if (!idle(b) || signedIn(b)) return false;
      const s = driveState(b);
      // also another account without signing out
      if (!s.linked || s.signedOut || !pick(4)) b.account = one(accounts);
      go(
        b,
        'sign in',
        syncs(b, (a) => a.destination.driveDestination.connect()),
      );
      return `sign in to ${b.account}`;
    },
    async sign_out(b) {
      if (!signedIn(b) || pick(2) || (!idle(b) && pick(3))) return false;
      await b.run((a) => a.destination.signOut());
      return 'sign out';
    },
    async switch(b) {
      if (accounts.length < 2 || idle(b) || !signedIn(b)) return false;
      const out = !pick(2);
      if (out) await b.run((a) => a.destination.signOut());
      b.account = one(accounts);
      await b.run((a) => a.destination.signIn());
      return `sign ${out ? 'out and ' : ''}in to ${b.account} meanwhile`;
    },
    lapse(b) {
      if (!signedIn(b) || pick(3)) return false;
      b.run((a) => a.gis.dropToken());
      return 'the token ends';
    },
    take_out(b) {
      const l = driveNow(b.account).files.filter((f) => f.kind !== 'goal');
      if (!idle(b) || !signedIn(b) || !l.length) return false;
      const f = one(l);
      const all = !pick(4);
      go(b, 'take out', (a) =>
        all
          ? a.destination.deleteRemoteRecordings()
          : a.destination.deleteItem(f.kind as Kind, f.id),
      );
      return `take out ${all ? 'every recording' : `${f.kind} ${f.id}`}`;
    },
    goal(b, i) {
      const g = b.run((a) => a.goal.loadGoal());
      if (g && !pick(3)) {
        goalsDeleted.add(g.id);
        ownGoal[i] = null;
        b.run((a) => a.goals.setGoal(null));
        return `remove goal ${g.id}`;
      }
      const next = { ...(g ?? setAim(newGoal('custom'), 'f0', 'raise')) };
      b.run((a) => a.goals.setGoal({ ...next, name: `g${++n}` }));
      const now = b.run((a) => a.goal.loadGoal())!;
      if (!g) ownGoal[i] = JSON.stringify(now);
      else if (ownGoal[i]) ownGoal[i] = JSON.stringify(now);
      return `set goal ${now.id} ${now.name}`;
    },
    keep(b) {
      const on = !b.app.settings.storageSettings.keepRecordings;
      b.run((a) => a.settings.updateSettings({ keepRecordings: on }));
      return `keep recordings: ${on}`;
    },
    async damage(b, i) {
      const l = [...devices[i].rows].filter(
        ([id, r]) =>
          !r.bad &&
          !r.alone &&
          [...drives.values()].some((d) =>
            d.files.some((f) => f.kind === 'progress' && f.id === id),
          ),
      );
      if (!l.length || pick(3)) return false;
      const [id] = one(l);
      await b.run(async (a) => {
        const d = await a.storage.db();
        const r = (await d.get('sessions', id))!;
        await d.put('sessions', { ...r, source: 'x' } as unknown as StoredRow);
      });
      return `damage ${id}`;
    },
    async close(b) {
      if (pick(3)) return false;
      await reopen(b);
      return 'close the page and open it';
    },
    time() {
      if (!wipes || pick(2)) return false;
      const minutes = 5 + pick(60);
      w.google.clock.tick(minutes * 60_000);
      return `${minutes} minutes later`;
    },
    wipe(b, i) {
      if (!wipes || !idle(b) || pick(3)) return false;
      if (driveState(b).linked && !signedIn(b)) return false;
      wiped = true;
      const { linked, signedOut, storeId } = driveState(b);
      const { rows, blobs } = devices[i];
      const now = {
        store: linked && !signedOut ? (storeId ?? null) : null,
        account: b.account,
        sessions: new Set(rows.keys()),
        recordings: new Set([
          ...[...blobs.values()].map((x) => x.rec),
          ...[...rows.values()].flatMap((x) => x.rec ?? []),
        ]),
      };
      confirmed.set(i, [...(confirmed.get(i) ?? []), now]);
      wiping.add(i);
      const broken = !pick(4);
      go(b, 'wipe', wipe(b, i, broken));
      return `DELETE EVERYTHING${broken ? ', and the browser fails' : ''}`;
    },
  };
  const often = 'save open_file save_file move sync sign_in take_out'.split(
    ' ',
  );
  const names = [...Object.keys(acts), ...often];
  /// While a request is on its way, the others go on recording.
  const meanwhile = 'save sync save sync sign_in move wipe'.split(' ');
  const choice = () => {
    if (w.late.length && pick(3)) return one(meanwhile);
    return part === 'late' && !pick(8) ? 'wipe' : one(names);
  };

  /// One request takes effect and is answered, or the connection ends before or after it.
  const answerOne = async (calm = false): Promise<boolean> => {
    await w.quiet();
    await look(`after ${log.at(-1) ?? ''}`);
    if (w.late.length && !pick(25)) {
      const x = one(w.late);
      const said = w.arrive(x)!.status;
      const then = pick(3);
      if (then) x.by.cut = true;
      if (then) disturbed.add(x.by);
      if (then === 2) await reopen(x.by);
      const end = ['', ', cut off', ', closed'][then];
      log.push(`a late request of ${x.by.name} arrives: ${said}${end}`);
      await w.quiet();
      await look('a late request');
      if (problems.length) fail(problems.join(', '));
    }
    if (!w.waiting.length) return false;
    const c = one(w.waiting);
    const flag = dec.decode(c.req.body).includes('"closing"');
    const ask = dec.decode(c.req.body).includes('"asked-');
    const loses = flag && part === 'late' && pick(3) > 0;
    const roll = calm ? 9 : loses ? 4 : pick(flag ? 6 : ask ? 12 : 60);
    if ((flag || ask) && roll > 3 && roll < 6) {
      if (roll === 4) c.by.cut = true;
      disturbed.add(c.by);
      w.delay(c);
      log.push(`${c.by.name}: the ${flag ? 'flag' : 'announcement'} is late`);
      return true;
    }
    if (roll === 0) c.by.cut = true;
    if (roll === 2) w.google.fail({ status: 503, times: 1 });
    if (roll < 3 || !w.google.takes(c.req)) disturbed.add(c.by);
    const answer = w.effect(c);
    if (roll === 1) c.by.cut = true;
    const what = `${c.by.name} ${c.req.method} ${c.req.url.slice(35, 65)}`;
    if (roll < 3)
      log.push(`${what}: ${['cut before', 'cut after', '503'][roll]}`);
    await look(what);
    if (roll === 3 && flag) {
      await reopen(c.by);
      log.push(`${c.by.name} closed after the flag`);
    } else await answer();
    await w.quiet();
    await look(`${what} answered`);
    if (problems.length) fail(problems.join(', '));
    return true;
  };
  await look('start');
  if (part === 'late')
    for (const [i, b] of w.all.entries()) {
      await acts.sign_in(b, i);
      while (await answerOne(true));
    }
  for (let k = 0; k < STEPS; k++) {
    const i = pick(3);
    if (!idle(w.all[i])) disturbed.add(w.all[i]);
    const did = await acts[choice()](w.all[i], i);
    if (did) {
      log.push(`${w.all[i].name} ${did}`);
      await look(did);
    }
    for (let m = pick(9); m > 0; m--) if (!(await answerOne())) break;
  }

  // --- everyone comes back, with a good connection
  const finish = async () => {
    do for (const b of w.all) b.cut = false;
    while (await answerOne(true));
  };
  w.google.faults = [];
  await finish();
  lagging = false;
  doing.clear();
  // what is still on its way comes when Google does not take its token any more, or never
  if (wipes) {
    w.google.clock.tick(3 * 3_600_000);
    for (const b of w.all) b.run((a) => a.gis.dropToken());
    while (w.late.length)
      if (pick(2)) w.arrive();
      else w.late.shift();
  }
  log.push('settle');
  const visit = async (account: string) => {
    for (const b of w.all) {
      if (signedIn(b)) await b.run((a) => a.destination.signOut());
      b.account = account;
      b.run((a) =>
        a.state.updateDriveState((s) => {
          s.signedOut = true;
        }),
      );
      for (let q = 0; q < 2; q++) {
        b.start(syncs(b, (a) => a.destination.syncNow({ interactive: true })));
        await finish();
      }
    }
  };
  for (let q = 0; q < 3; q++) for (const a of accounts) await visit(a);

  const there = (kind: string, id: string) =>
    [...drives.values()].some((d) =>
      d.files.some((f) => f.kind === kind && f.id === id),
    );
  // after "Delete everything" a device that was away brings back what it still has: that is documented
  if (!wiped) {
    for (const id of deleted.progress)
      if (there('progress', id) || devices.some((d) => d.rows.has(id)))
        fail(`deleted, and back: session ${id}`);
    for (const id of deleted.recording)
      if (
        there('recording', id) ||
        devices.some(
          (d) =>
            [...d.blobs.values()].some((b) => b.rec === id) ||
            [...d.rows.values()].some((r) => r.rec === id),
        )
      )
        fail(`deleted, and back: recording ${id}`);
    for (const id of goalsDeleted)
      if (there('goal', id) || devices.some((d) => d.goal?.includes(id)))
        fail(`deleted, and back: goal ${id}`);
  }
  for (const [a, d] of drives) {
    // two devices that started at the same moment made one each
    if (!d.stores.length || d.stores.some((x) => x.closing))
      fail(`${a} has no store, or one that is being emptied`);
    for (const f of d.files) {
      if (!d.stores.some((x) => x.id === f.in))
        fail(`${f.kind} ${f.id} is left from a store that is gone`);
      if (asked.has(f.file)) fail(`taken out, and there: ${f.kind} ${f.id}`);
      if (f.kind !== 'recording') continue;
      const ids = [f.of, f.id, `p-${f.id}`].map((id) => {
        while (into.has(`progress/${id}`)) id = into.get(`progress/${id}`)!;
        return id;
      });
      if (
        !ids.some(
          (id) =>
            there('progress', id) ||
            devices.some((x) => x.rows.has(id)) ||
            isOut('progress', id),
        )
      )
        fail(`recording ${f.id} is in Drive without a session`);
    }
  }
  devices.forEach((d, i) => {
    if (driveState(w.all[i]).wiping)
      fail(`${w.all[i].name} still has an unfinished wipe`);
    for (const [id, r] of d.rows) {
      if (r.bad && there('progress', id))
        fail(`still damaged on ${w.all[i].name}: ${id}`);
      if (
        r.rec &&
        !r.bad &&
        !d.blobs.has(id) &&
        !there('recording', r.rec) &&
        !wiped &&
        accounts.length === 1
      )
        fail(`a link to nothing on ${w.all[i].name}: ${id}`);
      const its = [...drives.values()]
        .flatMap((x) => x.files)
        .find((f) => f.kind === 'recording' && f.of === id && f.id !== id);
      if (!r.bad && !r.rec && its && !there('progress', its.id))
        fail(`${id} on ${w.all[i].name} does not show its recording`);
    }
    const { pending } = w.all[i].app.ui.driveUi;
    if (pending && w.all[i].app.settings.storageSettings.keepRecordings)
      fail(`${w.all[i].name} still shows ${pending} waiting`);
  });

  // --- and nothing moves any more
  for (const a of accounts) {
    await visit(a);
    w.google.log.length = 0;
    await visit(a);
    const writes = w.google.log.filter((l) => !l.startsWith('GET'));
    if (writes.length) fail(`${a} is written again: ${writes.join(', ')}`);
  }
}

describe('random sequences on three devices', () => {
  it.each(Array.from({ length: SEEDS }, (_, i) => FROM + i))(
    'seed %i',
    async (seed) => {
      const uuid = Object.getOwnPropertyDescriptor(crypto, 'randomUUID');
      const next = random(seed + 7777);
      crypto.randomUUID = () => {
        const h = () => (next(65536) + 65536).toString(16).slice(1);
        return `${h()}${h()}-${h()}-4${h().slice(1)}-a${h().slice(1)}-${h()}${h()}${h()}`;
      };
      try {
        await sequence(seed);
      } finally {
        if (uuid) Object.defineProperty(crypto, 'randomUUID', uuid);
        else delete (crypto as { randomUUID?: unknown }).randomUUID;
      }
    },
    60000,
  );
});
