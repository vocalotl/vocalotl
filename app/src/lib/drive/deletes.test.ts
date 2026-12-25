// "Deletes and the cloud" (docs/architecture.md), case by case, on up to three devices and two Google accounts. Each
// case is a way data was once lost, or came back, or could. Synthetic data only.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  Browsers,
  type Browser,
  type Call,
} from '../../../e2e/support/browsers';
import { newGoal, setAim } from '../goal';
import type { Session, StoredRow } from '../storage';
import { mkSession } from '../testkit';

const pcm = () => Int16Array.from({ length: 800 }, (_, i) => i - 400);
let w: Browsers;
let A: Browser;
let B: Browser;
let C: Browser;
beforeAll(async () => {
  w = await Browsers.open(['A', 'B', 'C']);
  [A, B, C] = w.all;
});
type DriveFile = ReturnType<Browsers['google']['drive']>['files'] extends Map<
  string,
  infer F
>
  ? F
  : never;
const plainEffect = Browsers.prototype.effect;
beforeEach(async () => {
  w.effect = plainEffect;
  await w.reset();
});

const save = (
  b: Browser,
  id = 's1',
  { keepProgress = true, drive = true } = {},
) =>
  w.do(b, (a) =>
    a.saving.saveTake(
      { keepRecordings: true, keepProgress, destinationId: '' },
      mkSession(id, '2026-01-01T00:00:00Z'),
      pcm(),
      drive ? a.destination.driveDestination : a.saving.browserDestination,
    ),
  );
const signIn = (b: Browser, account = 'X') => {
  b.account = account;
  return w.do(b, (a) => a.destination.signIn());
};
/// Sync, signing in first where needed.
const sync = async (b: Browser) =>
  expect(
    await w.do(b, (a) => a.destination.syncNow({ interactive: true })),
  ).toBe('done');
const signOut = (b: Browser) => w.do(b, (a) => a.destination.signOut());
const reload = (b: Browser) => b.run((a) => a.gis.dropToken());
const move = (b: Browser) => w.do(b, (a) => a.destination.moveAllToDrive());
const keepRecordings = (b: Browser, on: boolean) =>
  b.run((a) => a.settings.updateSettings({ keepRecordings: on }));
const wipe = (b: Browser) => w.do(b, (a) => a.destination.deleteEverything());
const takeOut = (b: Browser, kind: 'progress' | 'recording', id = 's1') =>
  w.do(b, (a) => a.destination.deleteItem(kind, id));
const deleteSession = (b: Browser, id = 's1') =>
  w.do(b, (a) => a.storage.deleteSession(id));
const deleteAudio = (b: Browser, id = 's1') =>
  w.do(b, (a) => a.storage.deleteAudio(id));
const backup = (b: Browser, audio = true) =>
  b.run(async (a) =>
    a.storage.exportJson(
      await a.storage.listSessions(),
      audio ? await a.storage.listAudio() : undefined,
      audio ? await a.storage.listRecordingOnly() : [],
      a.goal.loadGoal(),
    ),
  );
const restore = (b: Browser, text: string) =>
  w.do(b, async (a) => {
    const f = a.storage.parseExportFull(text);
    a.goals.importGoal(f.goal);
    return a.storage.importSessions(f.sessions, f.recordings, f.recordingOnly);
  });
const damage = (b: Browser, id = 's1', unlink = false) =>
  b.run(async (a) => {
    const d = await a.storage.db();
    const r = (await d.get('sessions', id))!;
    await d.put('sessions', {
      ...r,
      source: 'nowhere',
      ...(unlink ? { audio: undefined } : {}),
    } as unknown as StoredRow);
  });

const rows = (b: Browser) =>
  b.run(async (a) => (await a.storage.db()).getAll('sessions'));
const blobs = (b: Browser) =>
  b.run(async (a) => (await a.storage.db()).getAllKeys('audio'));
const goalOf = (b: Browser) => b.run((a) => a.goal.loadGoal());
const state = (b: Browser) => b.run((a) => a.state.loadDriveState());
/// The items in Drive, as "kind/id".
const inDrive = (account = 'X') =>
  [...w.google.drive(account).files.values()]
    .filter((f) => !['store', 'mark'].includes(f.appProperties.kind))
    .map((f) => `${f.appProperties.kind}/${f.appProperties.id}`)
    .sort();
const fileOf = (key: string, account = 'X') =>
  [...w.google.drive(account).files.values()].find(
    (f) => `${f.appProperties.kind}/${f.appProperties.id}` === key,
  )!;
/// Do something once, the moment a request has taken effect and before it is answered.
function when(is: (c: Call) => boolean, act: () => Promise<unknown> | void) {
  let done = false;
  w.effect = (c) => {
    const answer = plainEffect.call(w, c);
    if (done || !is(c)) return answer;
    done = true;
    w.effect = plainEffect;
    return async () => {
      await act();
      return answer();
    };
  };
  return () => done;
}
const text = (c: Call) => new TextDecoder().decode(c.req.body);
/// The next `n` lists show Drive as `see` says, once `from` holds.
function oldLists(
  n: number,
  see: (f: DriveFile) => DriveFile | null,
  from: () => boolean = () => true,
) {
  let shown = 0;
  w.effect = (c) => {
    if (c.req.method !== 'GET' || !c.req.url.includes('/files?') || !from())
      return plainEffect.call(w, c);
    if (shown === n) return plainEffect.call(w, c);
    shown++;
    const d = w.google.drive(c.by.account);
    const real = d.files;
    d.files = new Map(
      [...real].flatMap(([id, f]) => {
        const seen = see({ ...f, appProperties: { ...f.appProperties } });
        return seen ? [[id, seen] as const] : [];
      }),
    );
    try {
      return plainEffect.call(w, c);
    } finally {
      d.files = real;
    }
  };
  return () => shown;
}
/// The folder as it is now, for a list that comes later.
const snapshot = () =>
  new Map(
    [...w.google.drive('X').files].map(([id, f]) => [
      id,
      { ...f, appProperties: { ...f.appProperties } },
    ]),
  );
const isStore = (f: DriveFile) => f.appProperties.kind === 'store';
const inFolder = () => [...w.google.drive('X').files.values()];
/// A backup whose recordings are as long as before and sound different.
const edited = (file: string) => {
  const o = JSON.parse(file) as { recordings: Record<string, object> };
  const pcm16 = Buffer.from(new Int16Array(800).fill(77).buffer);
  for (const r of Object.values(o.recordings))
    Object.assign(r, { pcm16: pcm16.toString('base64') });
  return JSON.stringify(o);
};
const both = async (rounds = 2) => {
  for (let i = 0; i < rounds; i++) for (const b of [A, B]) await sync(b);
};

const goal = (name: string) => ({
  ...setAim(newGoal('custom'), 'f0', 'raise'),
  name,
});
const setGoal = (b: Browser, g: ReturnType<typeof goal> | null) =>
  w.do(b, (a) => a.goals.setGoal(g));

describe('nothing goes because it is missing somewhere', () => {
  it('a backup without recordings, imported over a damaged row, leaves the recording in Drive and linked', async () => {
    await save(A);
    await sync(A);
    const file = await backup(A, false);
    await damage(A);
    await signOut(A);
    await restore(A, file);
    await signIn(A);
    await both();
    expect(inDrive()).toEqual(['progress/s1', 'recording/s1']);
    expect((await rows(A))[0].audio?.bytes).toBe(1600);
  });

  it('a damaged row that lost its link, and an unreadable or missing session in Drive', async () => {
    await save(A);
    await sync(A);
    await damage(A, 's1', true);
    fileOf('progress/s1').bytes = new TextEncoder().encode('not json');
    await sync(A);
    expect(inDrive()).toContain('recording/s1');
    w.google.drive('X').files.delete(fileOf('progress/s1').id);
    await sync(A);
    expect(inDrive()).toContain('recording/s1');
  });

  it('a pull that repairs a row keeps the recording stored here', async () => {
    await save(A);
    keepRecordings(A, false);
    await sync(A);
    await damage(A, 's1', true);
    await sync(A);
    expect(await blobs(A)).toEqual(['s1']);
    expect((await rows(A))[0].audio?.bytes).toBe(1600);
  });

  it('a row repaired by an import while a pull downloads is not overwritten', async () => {
    await save(A);
    await sync(A);
    const file = JSON.parse(await backup(A, false));
    file.sessions[0].fileName = 'from-the-backup.wav';
    await damage(A);
    const done = when(
      (c) => c.req.url.includes('alt=media'),
      () =>
        A.run(async (a) => {
          const f = a.storage.parseExportFull(JSON.stringify(file));
          await a.storage.importSessions(f.sessions);
        }),
    );
    await sync(A);
    expect(done()).toBe(true);
    expect((await rows(A))[0]).toMatchObject({
      fileName: 'from-the-backup.wav',
    });
  });

  it('a file that vanished from Drive without a mark stays here, and goes up again with Move only', async () => {
    await save(A);
    keepRecordings(A, false);
    await sync(A);
    const files = w.google.drive('X').files;
    files.delete(fileOf('progress/s1').id);
    await sync(A);
    expect(inDrive()).toEqual([]);
    expect(await rows(A)).toHaveLength(1);
    expect(A.app.ui.driveUi.movable.sessions).toBe(1);
    await move(A);
    expect(inDrive()).toEqual(['progress/s1', 'recording/s1']);
  });

  it('a recording whose upload was cut off is compared before the one here goes', async () => {
    await save(A);
    when(
      (c) => c.req.method === 'POST' && text(c).includes('"kind":"recording"'),
      () => {
        fileOf('recording/s1').bytes.fill(0);
        A.cut = true;
      },
    );
    await w.do(A, (a) => a.destination.syncNow({ interactive: true }));
    expect(inDrive()).toEqual(['progress/s1', 'recording/s1']);
    A.cut = false;
    await sync(A);
    expect(await blobs(A)).toEqual([]);
    expect(new Int16Array(fileOf('recording/s1').bytes.slice().buffer)).toEqual(
      pcm(),
    );
  });
});

describe('a delete is final, everywhere', () => {
  it('reaches Drive and the other device, the audio file included', async () => {
    await save(A);
    await both();
    await signOut(A);
    await deleteSession(A);
    await signIn(A);
    await sync(A);
    expect(inDrive()).toEqual([]);
    await sync(B);
    expect(await rows(B)).toEqual([]);
  });

  it('of a recording only leaves the session on both devices', async () => {
    await save(A);
    await both();
    await deleteAudio(B);
    await both();
    expect(inDrive()).toEqual(['progress/s1']);
    expect((await rows(A)).map((r) => r.audio)).toEqual([undefined]);
  });

  it('starts a sync by itself when signed in', async () => {
    await save(A);
    await sync(A);
    await deleteSession(A);
    expect(inDrive()).toEqual([]);
  });

  it('made long ago on an offline device does not touch what was restored since', async () => {
    await save(A);
    const file = await backup(A);
    await both();
    reload(B);
    await deleteSession(B);
    await deleteSession(A);
    await signIn(C);
    await restore(C, file);
    await move(C);
    const [copy] = await rows(C);
    await sync(B);
    await sync(C);
    expect(copy.id).not.toBe('s1');
    expect(inDrive()).toEqual([`progress/${copy.id}`, `recording/${copy.id}`]);
    expect((await rows(C)).map((r) => r.id)).toEqual([copy.id]);
    await sync(A);
    expect((await rows(A)).map((r) => r.id)).toEqual([copy.id]);
  });

  it('also reaches a restored copy that became one with the item while Drive had not heard of the delete', async () => {
    await save(A);
    const file = await backup(A);
    await both();
    reload(B);
    await deleteSession(B);
    await signIn(C);
    await restore(C, file);
    await move(C);
    expect((await rows(C)).map((r) => r.id)).toEqual(['s1']);
    await sync(B);
    await sync(C);
    expect(await rows(C)).toEqual([]);
    expect(inDrive()).toEqual([]);
  });

  it('and one of the recording only does not either', async () => {
    await save(A);
    const file = await backup(A);
    await both();
    reload(B);
    await deleteAudio(B);
    await deleteSession(A);
    await restore(A, file);
    await move(A);
    await both();
    const [copy] = await rows(A);
    expect(inDrive()).toEqual([`progress/${copy.id}`, `recording/${copy.id}`]);
  });

  it('counts when it is the newest action and older ones arrive later', async () => {
    await save(A);
    const file = await backup(A);
    await both();
    reload(B);
    await deleteSession(B);
    await signIn(C);
    await restore(C, file);
    await sync(C);
    await sync(A);
    reload(A);
    for (const r of await rows(A)) await deleteSession(A, r.id);
    for (const b of [B, A, C, A]) await sync(b);
    expect(inDrive()).toEqual([]);
    expect(await rows(A)).toEqual([]);
  });

  it('is not undone by a clock that is wrong', async () => {
    await save(A);
    const file = await backup(A);
    await sync(A);
    await deleteSession(A);
    const now = Date.now;
    Date.now = () => now() + 3600e3;
    await restore(A, file);
    await move(A);
    Date.now = now;
    await sync(B);
    const [copy] = await rows(B);
    await deleteSession(B, copy.id);
    await both();
    expect(await rows(A)).toEqual([]);
    expect(inDrive()).toEqual([]);
  });

  it('takes along a recording that another device uploads at that moment', async () => {
    await save(A);
    keepRecordings(A, false);
    await both();
    keepRecordings(A, true);
    const done = when(
      (c) => c.by === A && c.req.url.includes('files?'),
      () => deleteSession(B),
    );
    await sync(A);
    expect(done()).toBe(true);
    await both();
    expect(inDrive()).toEqual([]);
    expect(await blobs(A)).toEqual([]);
  });

  it('is finished by another device when it was cut off after the mark', async () => {
    await save(A);
    await both();
    when(
      (c) => text(c).includes('"why":"deleted"'),
      () => {
        B.cut = true;
      },
    );
    await deleteSession(B);
    expect(inDrive()).toEqual(['progress/s1', 'recording/s1']);
    await sync(A);
    expect(inDrive()).toEqual([]);
    expect(await rows(A)).toEqual([]);
  });

  it('of a session removes a recording held here also when the session was restored without it', async () => {
    await save(A);
    keepRecordings(A, false);
    await sync(A);
    const file = await backup(A, false);
    await sync(B);
    await deleteSession(B);
    await restore(B, file);
    await both();
    expect(await blobs(A)).toEqual([]);
    expect((await rows(B)).map((r) => r.audio)).toEqual([undefined]);
  });

  it.each([
    { key: 7 },
    { key: 'progress' },
    { key: '/' },
    { key: 'progress/../x y' },
    { key: 'store/store' },
    { key: 'zap/s1' },
  ])(
    'a damaged record %j does not stop syncing or delete anything',
    async (r) => {
      await save(A);
      await sync(A);
      await A.run(async (a) => (await a.storage.db()).put('gone', r as never));
      await both();
      expect(inDrive()).toEqual(['progress/s1', 'recording/s1']);
      expect(state(A).lastError).toBeUndefined();
      expect(await rows(A)).toHaveLength(1);
    },
  );
});

describe('a restore', () => {
  it('after a delete comes back as a new item, goes up with Move, and nothing is written again and again', async () => {
    await save(A);
    const file = await backup(A);
    await both();
    await deleteSession(A);
    await restore(A, file);
    await sync(A);
    expect(A.app.ui.driveUi.movable).toEqual({ sessions: 1, recordings: 1 });
    expect(inDrive()).toEqual([]);
    await move(A);
    await both(3);
    const [copy] = await rows(A);
    expect(copy).toMatchObject({ origin: 's1' });
    expect(inDrive()).toEqual([`progress/${copy.id}`, `recording/${copy.id}`]);
    w.google.log.length = 0;
    await both(3);
    expect(w.google.log.filter((l) => !l.startsWith('GET'))).toEqual([]);
  });

  it('on a device that has not heard of the delete adds nothing, and the delete holds', async () => {
    await save(A);
    const file = await backup(A);
    await both();
    reload(B);
    await deleteSession(A);
    expect(await restore(B, file)).toBe(0);
    await sync(B);
    expect(await rows(B)).toEqual([]);
    expect(await restore(B, file)).toBe(1);
  });

  it('of something that is still in Drive leaves one of it, with its recording', async () => {
    await save(A);
    const file = await backup(A);
    await sync(A);
    await restore(B, file);
    await sync(B);
    expect((await rows(B)).map((r) => r.id)).toEqual(['s1']);
    expect(await blobs(B)).toEqual([]);
    expect(inDrive()).toEqual(['progress/s1', 'recording/s1']);
  });

  it('that another device took for a copy keeps the recording that is only here', async () => {
    await save(A);
    const file = await backup(A);
    await deleteAudio(A);
    await restore(B, file);
    const [{ id }] = await rows(B);
    await signIn(C);
    await sync(C);
    // A sends the original after B looked and before B sends its copy
    when(
      (c) => c.by === B && c.req.url.includes('generateIds'),
      async () => {
        await sync(A);
        when(
          (c) => text(c).includes('"kind":"progress"'),
          () => {
            B.cut = true;
          },
        );
      },
    );
    await move(B);
    // the recording of B's copy is still to come: until then the copy stays, whatever becomes of the original
    await sync(A);
    expect(inDrive()).toEqual(['progress/s1', `progress/${id}`].sort());
    B.cut = false;
    await sync(B);
    expect(await rows(B)).toMatchObject([{ id: 's1', audio: { id } }]);
    expect(inDrive()).toEqual(['progress/s1', `recording/${id}`].sort());
  });

  it('that holds a recording Drive does not have gives it back to the session', async () => {
    await save(A);
    const file = await backup(A);
    await sync(A);
    await deleteAudio(A);
    await restore(B, file);
    await sync(B);
    expect(await blobs(B)).toEqual(['s1']);
    expect(await rows(B)).toHaveLength(1);
  });
});

describe('Delete from Drive', () => {
  it('holds after an import, on every device, until Move', async () => {
    await save(A);
    const file = await backup(A);
    await deleteSession(A);
    await restore(A, file);
    await move(A);
    const [{ id }] = await rows(A);
    await sync(B);
    await w.do(A, (a) => a.destination.deleteItem('progress', id));
    await both();
    expect(inDrive()).toEqual([`recording/${id}`]);
    expect(await rows(A)).toHaveLength(1);
    expect(await rows(B)).toHaveLength(1);
    await move(A);
    expect(inDrive()).toEqual([`progress/${id}`, `recording/${id}`]);
  });

  it('counts beforehand the recordings that are only here and only in Drive, also while signed out', async () => {
    const places = (b: Browser) =>
      w.do(b, (a) => a.destination.recordingPlaces());
    await save(A);
    await sync(A);
    await sync(B);
    await save(B, 's2', { drive: false });
    await save(B, 's3', { drive: false });
    expect(await places(A)).toEqual({ onlyHere: 0, onlyInDrive: 1 });
    expect(await places(B)).toEqual({ onlyHere: 2, onlyInDrive: 1 });
    reload(B);
    expect(await places(B)).toEqual({ onlyHere: 2, onlyInDrive: 1 });
    await w.do(A, (a) => a.destination.deleteRemoteRecordings());
    expect(await places(B)).toEqual({ onlyHere: 2, onlyInDrive: 1 });
    await signIn(B);
    expect(await places(B)).toEqual({ onlyHere: 2, onlyInDrive: 0 });
  });

  it('of all recordings leaves the audio on devices', async () => {
    await save(A);
    await sync(A);
    await sync(B);
    await B.run(async (a) =>
      (await a.storage.db()).put('audio', {
        id: 's1',
        rate: 16000,
        pcm: pcm(),
      }),
    );
    expect(await w.do(A, (a) => a.destination.deleteRemoteRecordings())).toBe(
      1,
    );
    await both();
    expect(inDrive()).toEqual(['progress/s1']);
    expect(await blobs(B)).toEqual(['s1']);
    expect((await rows(B))[0].audio).toBeDefined();
    expect((await rows(A))[0].audio).toBeUndefined();
  });

  it('of a recording kept without results leaves nothing of it', async () => {
    await save(A, 's1', { keepProgress: false });
    await both();
    expect(inDrive()).toEqual(['progress/s1', 'recording/s1']);
    await w.do(A, (a) => a.destination.deleteItem('recording', 's1'));
    await both();
    expect(inDrive()).toEqual([]);
    expect(await rows(A)).toEqual([]);
    expect(await rows(B)).toEqual([]);
  });

  it('knows that a recording has no copy on this device, also without a row', async () => {
    await save(A);
    await sync(A);
    const only = (b: Browser) =>
      b.run((a) => a.destination.recordingOnlyInDrive('s1'));
    expect(await only(A)).toBe(true);
    expect(await only(B)).toBe(true);
    await save(C);
    expect(await only(C)).toBe(false);
  });
});

describe('recordings on this device', () => {
  it('a session never points to a recording that is nowhere', async () => {
    await save(A);
    keepRecordings(A, false);
    await sync(A);
    await sync(B);
    expect((await rows(B))[0].audio).toBeUndefined();
    await w.do(A, (a) => a.storage.deleteAllAudio());
    expect((await rows(A))[0].audio).toBeUndefined();
  });
});

describe('two accounts', () => {
  it('a delete waits for the account that has the item', async () => {
    await save(A);
    await sync(A);
    await signOut(A);
    await deleteSession(A);
    await signIn(A, 'Y');
    await sync(A);
    expect(inDrive('Y')).toEqual([]);
    expect([...w.google.drive('Y').files.values()]).toHaveLength(1); // not even its id is told there
    await signOut(A);
    await signIn(A, 'X');
    await sync(A);
    expect(inDrive('X')).toEqual([]);
    expect(await rows(A)).toEqual([]);
  });

  it('items of the first are not sent to the second, also when that is empty, unless moved there', async () => {
    await save(A);
    await sync(A);
    reload(A);
    A.account = 'Y';
    expect(
      await w.do(A, (a) => a.destination.syncNow({ interactive: true })),
    ).toBe('failed');
    expect(state(A).lastError?.kind).toBe('account');
    expect(w.google.drive('Y').files.size).toBe(0);
    await signOut(A);
    await signIn(A, 'Y');
    await sync(A);
    expect(inDrive('Y')).toEqual([]);
    await move(A);
    expect(inDrive('Y')).toEqual(['progress/s1']);
  });
});

describe('the goal', () => {
  it('restored from a backup stays, also after its removal was synced', async () => {
    await setGoal(A, goal('Mine'));
    await sync(A);
    const file = await backup(A);
    await setGoal(A, null);
    await sync(A);
    expect(inDrive()).toEqual([]);
    await restore(A, file);
    await both();
    expect(goalOf(A)?.name).toBe('Mine');
    expect(goalOf(B)?.name).toBe('Mine');
  });

  it('set while the removal of the old one uploads stays', async () => {
    await setGoal(A, goal('Old'));
    await sync(A);
    reload(A);
    await setGoal(A, null);
    const done = when(
      (c) => text(c).includes('"why":"deleted"'),
      () => A.run((a) => a.goals.setGoal(goal('New'))),
    );
    await sync(A);
    expect(done()).toBe(true);
    expect(goalOf(A)?.name).toBe('New');
    await both();
    expect(goalOf(B)?.name).toBe('New');
  });

  it('edited while a newer one downloads stays', async () => {
    await setGoal(A, goal('One'));
    await both();
    await setGoal(B, { ...goalOf(B)!, name: 'Two' });
    const done = when(
      (c) => c.by === A && c.req.url.includes('alt=media'),
      () => A.run((a) => a.goals.setGoal({ ...goalOf(A)!, name: 'Three' })),
    );
    await sync(A);
    expect(done()).toBe(true);
    expect(['Two', 'Three']).toContain(goalOf(A)?.name);
    await both();
    expect(goalOf(A)?.name).toBe(goalOf(B)?.name);
  });

  it('removed before Drive was used does not remove another device’s', async () => {
    await setGoal(A, goal('Phone goal'));
    await sync(A);
    await setGoal(B, goal('Laptop try'));
    await setGoal(B, null);
    await both();
    expect(goalOf(A)?.name).toBe('Phone goal');
    expect(goalOf(B)?.name).toBe('Phone goal');
  });
});

describe('Delete everything', () => {
  it('cut off half way goes on at the next sync, and nothing comes back', async () => {
    await save(A);
    await save(A, 's2');
    await sync(A);
    let n = 0;
    when(
      (c) => c.req.method === 'DELETE' && ++n === 2,
      () => {
        A.cut = true;
      },
    );
    const { sessions, left } = await wipe(A);
    expect(sessions).toBe(2);
    expect(left).toBeTruthy();
    expect(w.google.drive('X').files.size).toBeGreaterThan(0);
    expect(await rows(A)).toEqual([]);
    A.cut = false;
    await sync(A);
    expect(w.google.drive('X').files.size).toBe(0);
    expect(await rows(A)).toEqual([]);
    expect(state(A).linked).toBe(false);
  });

  it('is finished by any device, which keeps its own copies and sends nothing back', async () => {
    await save(A);
    await both();
    when(
      (c) => c.req.method === 'DELETE',
      () => {
        A.cut = true;
      },
    );
    await wipe(A);
    const go = () =>
      w.do(B, (a) => a.destination.syncNow({ interactive: true }));
    expect(await go()).toBe('failed');
    expect(state(B).lastError?.kind).toBe('emptied');
    expect(w.google.drive('X').files.size).toBe(0);
    expect(await rows(B)).toHaveLength(1);
    expect(await go()).toBe('failed');
    await signOut(B);
    await sync(B);
    expect(inDrive()).toEqual([]);
    expect(await rows(B)).toHaveLength(1);
    await move(B);
    expect(inDrive()).toEqual(['progress/s1']);
  });

  it('that cannot reach Drive deletes nothing', async () => {
    await save(A);
    await sync(A);
    w.google.fail({ when: 'PATCH', status: 403, times: Infinity });
    await expect(wipe(A)).rejects.toThrow();
    expect(await rows(A)).toHaveLength(1);
    expect(inDrive()).toEqual(['progress/s1', 'recording/s1']);
  });

  it('while signed out keeps only the ids Drive has yet to hear of', async () => {
    await save(A);
    await save(A, 's2', { drive: false });
    await sync(A);
    await signOut(A);
    await deleteSession(A);
    await deleteSession(A, 's2');
    await wipe(A);
    expect(
      await A.run(async (a) => (await a.storage.db()).getAllKeys('gone')),
    ).toEqual(['progress/s1', 'recording/s1']);
    await sync(A);
    expect(await rows(A)).toEqual([]);
    expect(inDrive()).toEqual([]);
  });

  it('takes along what another device was sending at that moment', async () => {
    await save(A);
    await both();
    await save(B, 's2', { drive: false });
    const done = when(
      (c) => c.by === B && text(c).includes('"kind":"recording"'),
      () => {
        // as another device's last requests leave it
        const { files } = w.google.drive('X');
        for (const f of [...files.values()])
          if (f.appProperties.id !== 's2') files.delete(f.id);
      },
    );
    await w.do(B, (a) => a.destination.moveAllToDrive());
    expect(done()).toBe(true);
    expect(inDrive()).toEqual([]);
    expect(await blobs(B)).toEqual(['s2']);
  });

  const isFlag = (c: Call) => text(c).includes('"closing"');
  const open = (account = 'X') =>
    [...w.google.drive(account).files.values()].filter(
      (f) => isStore(f) && !f.appProperties.closing,
    );
  const notes = (b: Browser) => Object.keys(state(b).wiping ?? {}).length;
  const view = (b: Browser) =>
    b.run(async (a) => {
      await a.ui.refreshDriveUi();
      return a.ui.syncView().title;
    });
  /// "Delete everything", and the closing request is lost before (`arrives` false) or after it took effect.
  const lost = async (b: Browser, arrives: boolean) => {
    w.effect = (c) => {
      if (c.by !== b || !isFlag(c)) return plainEffect.call(w, c);
      if (!arrives) b.cut = true;
      const answer = plainEffect.call(w, c);
      b.cut = true;
      return answer;
    };
    const said = await wipe(b).catch((e: Error) => e);
    w.effect = plainEffect;
    b.cut = false;
    return said;
  };
  /// "Delete everything", and its page gives up on the closing request, which is still on its way (`w.arrive`).
  const delayed = async (b: Browser) => {
    w.effect = (c) => {
      if (c.by !== b || !isFlag(c)) return plainEffect.call(w, c);
      b.cut = true;
      w.delay(c);
      return () => {};
    };
    const said = await wipe(b).catch((e: Error) => e);
    w.effect = plainEffect;
    b.cut = false;
    return said;
  };
  /// Google does not take any token of before any more.
  const tokensEnd = (minutes = 80) => {
    w.google.clock.tick(minutes * 60_000);
    w.all.forEach(reload);
  };
  /// The database of the listening page cannot be read, so emptying this browser fails.
  const locked = async <T>(b: Browser, f: () => Promise<T>): Promise<T> => {
    const { idb } = b;
    const real = idb.databases;
    idb.databases = () => Promise.reject(new Error('The storage is locked.'));
    try {
      return await f();
    } finally {
      idb.databases = real;
    }
  };

  it('deletes nothing, here or in Drive, while nobody knows whether Drive heard of it', async () => {
    for (const arrives of [true, false]) {
      await w.reset();
      await save(A);
      await sync(A);
      const said = await lost(A, arrives);
      expect(said).toMatchObject({
        name: 'Error',
        message: 'Google Drive did not answer.',
      });
      await w.reopen(A);
      expect(await rows(A)).toHaveLength(1);
      expect(inDrive()).toHaveLength(2);
      await signIn(A);
      expect([notes(A), await view(A)]).toEqual([1, '1 change waiting']);
      await sync(A);
      expect([notes(A), (await rows(A)).length, inFolder().length]).toEqual(
        arrives ? [0, 0, 0] : [1, 1, 3],
      );
      if (arrives) continue;
      tokensEnd();
      await sync(A);
      expect([notes(A), await view(A)]).toEqual([0, 'Up to date']);
      expect([(await rows(A)).length, inDrive().length]).toEqual([1, 2]);
    }
  });

  it('is settled at once when only the answer was lost', async () => {
    for (const arrives of [true, false]) {
      await w.reset();
      await save(A);
      await sync(A);
      w.effect = (c) => {
        if (!isFlag(c)) return plainEffect.call(w, c);
        A.cut = !arrives;
        plainEffect.call(w, c);
        return () => {
          A.cut = false;
          c.answer('lost');
        };
      };
      const said = await wipe(A).catch((e: Error) => e);
      expect((said as Error).name).toBe(arrives ? undefined : 'Error');
      expect([(await rows(A)).length, inFolder().length, notes(A)]).toEqual(
        arrives ? [0, 0, 0] : [1, 3, 1],
      );
    }
  });

  it('that never reached Drive does not come back when the others have gone on', async () => {
    await save(A);
    await both();
    await lost(A, false);
    await save(B, 'new');
    await sync(B);
    await w.reopen(A);
    tokensEnd();
    await both();
    expect(await rows(A)).toHaveLength(2);
    expect(await rows(B)).toHaveLength(2);
    expect(inDrive()).toHaveLength(4);
    await wipe(A); // confirmed again
    expect([await rows(A), inFolder()]).toEqual([[], []]);
  });

  it('that arrives late costs no recording that was made since, on any device, and nothing goes up again without Move', async () => {
    for (const released of [false, true]) {
      await w.reset();
      await save(A);
      await both();
      if (released) await save(B, 'old');
      await both();
      expect(await delayed(A)).toMatchObject({ name: 'Error' });
      await save(A, 'newA');
      await save(B, 'newB');
      await both(3);
      expect(inDrive()).toHaveLength(released ? 8 : 6);
      expect([await blobs(A), await blobs(B)]).toEqual([['newA'], ['newB']]);
      expect(w.arrive()?.status).toBe(200);
      for (let i = 0; i < 2; i++)
        for (const b of [B, A])
          await w.do(b, (a) => a.destination.syncNow({ interactive: true }));
      await signOut(B);
      await both(3);
      expect([notes(A), inDrive()]).toEqual([0, []]);
      const linked = async (b: Browser) =>
        (await rows(b)).filter((x) => x.audio).map((x) => x.id);
      expect([await blobs(A), await blobs(B)]).toEqual([['newA'], ['newB']]);
      expect((await rows(A)).map((x) => x.id)).toEqual(['newA', 'newB']);
      expect([await linked(A), await linked(B)]).toEqual([['newA'], ['newB']]);
      await move(A);
      await move(B);
      expect(inDrive()).toContain('recording/newA');
      expect(inDrive()).toContain('recording/newB');
    }
  });

  it('that arrives after Google stopped taking its token is void', async () => {
    await save(A);
    await both();
    await delayed(A);
    tokensEnd(50);
    await sync(A);
    expect(notes(A)).toBe(1);
    tokensEnd(20);
    expect(w.arrive()?.status).toBe(401);
    await sync(A);
    expect([notes(A), open().length]).toEqual([0, 1]);
    await both();
    for (const b of [A, B]) expect(await rows(b)).toHaveLength(1);
    await wipe(B); // a later one still works
    expect(inFolder()).toEqual([]);
  });

  it('that arrives while it is being given up counts', async () => {
    await save(A);
    await sync(A);
    await delayed(A);
    // the last moment: Google has said its time, and the store is read once more
    w.effect = (c) => {
      const answer = plainEffect.call(w, c);
      if (w.late.length && c.req.url.includes('uploadType=multipart')) {
        w.google.clock.tick(3_000_000);
        w.arrive();
      }
      return answer;
    };
    await sync(A);
    expect([await rows(A), inFolder(), notes(A)]).toEqual([[], [], 0]);
  });

  it('waits as long, whatever the clock of the device says', async () => {
    const real = Date.now;
    for (const years of [-5, 5]) {
      await w.reset();
      await save(A);
      await sync(A);
      await delayed(A);
      Date.now = () => real() + years * 365 * 86_400_000;
      try {
        await w.reopen(A);
        await sync(A);
        expect(notes(A)).toBe(1);
        tokensEnd();
        await sync(A);
        expect(notes(A)).toBe(0);
      } finally {
        Date.now = real;
      }
    }
  });

  describe('is announced before it is sent', () => {
    const isAsk = (c: Call) => text(c).includes('"asked-');
    const asks = () =>
      inFolder()
        .filter(isStore)
        .map((f) =>
          Object.entries(f.appProperties)
            .filter(([k]) => k.startsWith('asked-'))
            .map(([, v]) => Number(v)),
        );
    /// Whether B keeps a recording that it has just sent.
    const keeps = async (id: string) => {
      await save(B, id);
      await sync(B);
      expect(inDrive()).toContain(`recording/${id}`);
      return (await blobs(B)).includes(id);
    };

    it('without an answer nothing is sent, and nothing is deleted', async () => {
      for (const arrives of [false, true]) {
        await w.reset();
        await save(A);
        await both();
        let flags = 0;
        w.effect = (c) => {
          if (isFlag(c)) flags++;
          if (!isAsk(c)) return plainEffect.call(w, c);
          A.cut = true;
          w.delay(c);
          return () => {};
        };
        await expect(wipe(A)).rejects.toMatchObject({ name: 'DriveError' });
        w.effect = plainEffect;
        A.cut = false;
        expect([flags, notes(A), (await rows(A)).length]).toEqual([0, 0, 1]);
        if (arrives) w.arrive();
        expect(await keeps('b1')).toBe(arrives);
        tokensEnd();
        await sync(B);
        expect(await blobs(B)).toEqual([]);
        expect(inDrive()).toHaveLength(4);
      }
    });

    it('and one does not shorten another: the latest that is still running counts', async () => {
      await save(A);
      await both();
      await delayed(A);
      const [[first]] = asks();
      tokensEnd(40);
      await signIn(A);
      await delayed(A);
      expect(asks()[0]).toHaveLength(2);
      expect(Math.max(...asks()[0])).toBeGreaterThan(first);
      await signIn(B);
      await delayed(B);
      expect(asks()[0]).toHaveLength(3);
      tokensEnd(35); // the first has run out
      expect(await keeps('b1')).toBe(true);
      tokensEnd(40);
      expect(await keeps('b2')).toBe(false);
      expect(await blobs(B)).toEqual([]);
      // what has run out is not kept for ever
      await signIn(A);
      await delayed(A);
      expect(asks()[0]).toHaveLength(1);
    });

    it('and one that cannot be read never runs out', async () => {
      await save(A);
      await both();
      inFolder().find(isStore)!.appProperties['asked-x'] = 'soon';
      tokensEnd();
      expect(await keeps('b1')).toBe(true);
    });

    it('on every store of the account before the first closing request, and on one that shows up later', async () => {
      for (const later of [false, true]) {
        await w.reset();
        await save(A);
        await both();
        const second = () => {
          const [first] = inFolder().filter(isStore);
          w.google.drive('X').files.set('another', {
            ...first,
            id: 'another',
            appProperties: Object.fromEntries(
              Object.entries(first.appProperties).filter(
                ([k]) => k !== 'closing' && !k.startsWith('asked-'),
              ),
            ),
          });
        };
        const seen: number[] = [];
        w.watch = (c) => {
          if (isFlag(c)) seen.push(asks().filter((l) => !l.length).length);
        };
        if (later) when(isFlag, second);
        else second();
        await wipe(A);
        w.watch = () => {};
        expect(seen).toEqual([0, 0]);
        expect(inFolder()).toEqual([]);
      }
    });

    it('with the token it was announced for, or not at all', async () => {
      await save(A);
      await sync(A);
      let flags = 0;
      w.effect = (c) => {
        if (isFlag(c)) flags++;
        const answer = plainEffect.call(w, c);
        if (!isAsk(c)) return answer;
        return async () => {
          await A.run((a) => a.gis.requestToken(''));
          await answer();
        };
      };
      await expect(wipe(A)).rejects.toMatchObject({ name: 'DriveError' });
      expect([flags, notes(A), (await rows(A)).length]).toEqual([0, 0, 1]);
    });

    it('not without a new time from Google', async () => {
      await save(A);
      await sync(A);
      const { clock } = w.google;
      clock.now = inFolder().find(isStore)!.modified!;
      clock.tick = () => clock.now;
      await expect(wipe(A)).rejects.toMatchObject({ name: 'DriveError' });
      expect([asks(), open().length, notes(A)]).toEqual([[[]], 1, 0]);
    });

    it('a device that is full meanwhile says that the recording is not saved', async () => {
      await save(A);
      await both();
      await delayed(A);
      expect(await keeps('b1')).toBe(true);
      const { put } = IDBObjectStore.prototype;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === 'audio')
          throw new DOMException('full', 'QuotaExceededError');
        return put.apply(this, args);
      };
      try {
        expect(await save(B, 'b2')).toMatchObject({
          progressSaved: true,
          recordingSaved: false,
          recordingFailed: true,
        });
      } finally {
        IDBObjectStore.prototype.put = put;
      }
      expect(await blobs(B)).toEqual(['b1']);
    });
  });

  it('on two devices, one after the other: each empties itself only when it is heard', async () => {
    await save(A);
    await save(B, 'b');
    await both();
    await lost(A, false);
    await lost(B, true);
    await sync(B);
    expect([await rows(B), inFolder(), notes(B)]).toEqual([[], [], 0]);
    expect(await rows(A)).toHaveLength(2);
    // the store that A asked to close is gone
    await sync(A);
    expect([await rows(A), notes(A)]).toEqual([[], 0]);
  });

  it('and another device that closes the store meanwhile: it is carried through', async () => {
    await save(A);
    await both();
    await lost(A, false);
    await lost(B, true);
    await sync(A);
    expect([await rows(A), inFolder(), notes(A)]).toEqual([[], [], 0]);
    await sync(B);
    expect([await rows(B), notes(B)]).toEqual([[], 0]);
  });

  it('while another device is emptying Drive goes through, and a sync does not take it for another account', async () => {
    await save(A);
    await both();
    await lost(A, true);
    await save(B, 'b1', { drive: false });
    expect(await wipe(B)).toEqual({ sessions: 2 });
    expect([await rows(B), inFolder(), notes(B)]).toEqual([[], [], 0]);

    await w.reset();
    await save(A);
    await both();
    await lost(A, true);
    for (let i = 0; i < 2; i++) {
      await w.do(B, (a) => a.destination.syncNow());
      expect(state(B).lastError?.kind).toBe('emptied');
    }
    expect(state(B).lastError?.message).not.toContain('account');
    expect(await rows(B)).toMatchObject([{ id: 's1', audio: undefined }]);
    await expect(wipe(B)).rejects.toMatchObject({ kind: 'emptied' });
    expect(await rows(B)).toHaveLength(1);
  });

  it('that another device presses between the list and the look at the store is not another account either', async () => {
    await save(A);
    await both();
    const pressed = when(
      (c) =>
        c.by === B && c.req.method === 'GET' && c.req.url.includes('/files?'),
      () => {
        inFolder().find(isStore)!.appProperties.closing = '1';
      },
    );
    await w.do(B, (a) => a.destination.syncNow());
    expect(pressed()).toBe(true);
    expect([state(B).lastError?.kind, state(B).away]).toEqual([
      'emptied',
      'emptied',
    ]);
  });

  it('that waits for an account nobody signs in to can be dismissed: only the note goes', async () => {
    await save(A);
    await sync(A);
    await lost(A, true);
    const [store] = Object.keys(state(A).wiping!);
    const elsewhere = () => [...A.app.ui.driveUi.unfinishedElsewhere];
    expect([await view(A), elsewhere()]).toEqual(['1 change waiting', []]);
    await signOut(A);
    await signIn(A, 'Y');
    await sync(A);
    expect([await view(A), elsewhere()]).toEqual(['1 change waiting', [store]]);
    await A.run((a) => a.destination.dismissUnfinished(store));
    expect([await view(A), elsewhere()]).toEqual(['Up to date', []]);
    expect([(await rows(A)).length, inDrive().length]).toEqual([1, 2]);
  });

  it('that is unfinished does not stop the sync when Google does not say whose account it is', async () => {
    await save(A);
    await sync(A);
    await lost(A, false);
    w.google.fail({ when: '/about', status: 403, times: Infinity });
    await save(A, 'n1');
    await sync(A);
    expect([inDrive().length, notes(A)]).toEqual([4, 1]);
    // the store is gone: whose account this is matters now
    const { faults } = w.google;
    w.google.faults = [];
    await sync(B);
    await wipe(B);
    w.google.faults = faults;
    await w.do(A, (a) => a.destination.syncNow());
    expect([(await rows(A)).length, notes(A)]).toEqual([2, 1]);
    w.google.faults = [];
    await sync(A);
    expect([(await rows(A)).map((x) => x.id), notes(A)]).toEqual([['n1'], 0]);

    // a store that has the flag says itself whose it is
    await w.reset();
    await save(A);
    await sync(A);
    await lost(A, true);
    w.google.fail({ when: '/about', status: 403, times: Infinity });
    await sync(A);
    expect([await rows(A), inFolder(), notes(A)]).toEqual([[], [], 0]);

    // and the note of one account does not hold up another
    await w.reset();
    await save(A);
    await sync(A);
    await lost(A, true);
    await signOut(A);
    await signIn(A, 'Y');
    await sync(A);
    w.google.fail({ when: '/about', status: 403, times: Infinity });
    await save(A, 'y1');
    await sync(A);
    expect([inDrive('Y').length, notes(A)]).toEqual([2, 1]);
  });

  it('asked for twice: Google refuses the second, and the first can still arrive', async () => {
    await save(A);
    await sync(A);
    await delayed(A);
    w.google.fail({
      when: (q) => q.url.endsWith('=id,appProperties'),
      status: 403,
    });
    await expect(wipe(A)).rejects.toMatchObject({ name: 'Error' });
    expect([notes(A), (await rows(A)).length]).toEqual([1, 1]);
    w.arrive();
    await sync(A);
    expect([await rows(A), inFolder(), notes(A)]).toEqual([[], [], 0]);
  });

  it('made up for later leaves the storage settings to whoever has recorded since', async () => {
    const kept = () =>
      A.run((a) => {
        a.settings.reloadSettings();
        const { keepRecordings, destinationId } = a.settings.storageSettings;
        return [keepRecordings, destinationId];
      });
    for (const since of [true, false]) {
      await w.reset();
      await save(A);
      await sync(A);
      await lost(A, true);
      reload(A);
      if (since) await save(A, 'since');
      await sync(A);
      expect((await rows(A)).length).toBe(since ? 1 : 0);
      expect(kept()).toEqual(since ? [true, 'drive'] : [false, 'browser']);
    }
  });

  it('is not taken for finished when the answer says nothing', async () => {
    await save(A);
    await sync(A);
    await lost(A, false);
    w.effect = (c) => {
      const answer = plainEffect.call(w, c);
      if (c.req.method !== 'GET' || !/\/files\/fid\w+\?fields/.test(c.req.url))
        return answer;
      return () => {
        w['held'].delete(c.by);
        c.answer({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: '{}',
        });
      };
    };
    await signIn(A);
    expect(await w.do(A, (a) => a.destination.syncNow())).toBe('failed');
    w.effect = plainEffect;
    expect([(await rows(A)).length, notes(A)]).toEqual([1, 1]);
  });

  it('asked for twice is not said to have deleted nothing while the first is unknown', async () => {
    await save(A);
    await sync(A);
    await lost(A, true);
    await save(A, 's2', { drive: false });
    A.cut = true;
    await expect(wipe(A)).rejects.toMatchObject({ name: 'Error' });
    A.cut = false;
    await sync(A);
    expect([await rows(A), inFolder()]).toEqual([[], []]);
  });

  it('takes only what was here when it was confirmed, whatever its date', async () => {
    await setGoal(A, goal('Before'));
    await save(A);
    const file = await backup(A);
    await sync(A);
    A.run(() => localStorage.setItem('vocalotl-theme', 'dark'));
    const said = await locked(A, () => wipe(A).catch((e: Error) => e));
    expect(said).toMatchObject({ message: 'The storage is locked.' });
    reload(A); // no sync before the page is opened again
    await restore(A, file);
    await save(A, 'later');
    await setGoal(A, goal('Since'));
    await w.reopen(A);
    expect(await rows(A)).toHaveLength(2);
    expect(await blobs(A)).toHaveLength(2);
    expect((await rows(A)).map((r) => r.id)).not.toContain('s1');
    expect(goalOf(A)?.name).toBe('Since');
    expect(A.run(() => localStorage.getItem('vocalotl-theme'))).toBeNull();
    await sync(A);
    expect([notes(A), (await rows(A)).length]).toEqual([0, 2]);
    // what was saved for Drive since is still to go there; the import needs Move
    await sync(A);
    expect(inDrive()).toContain('progress/later');
    expect(inDrive()).toContain('recording/later');
    expect(inDrive()).not.toContain('progress/s1');
    expect(inDrive()).toHaveLength(3); // with the goal
  });

  it('that was confirmed for Drive too never empties only this browser', async () => {
    await save(A);
    await sync(A);
    const said = w
      .do(A, (a) => {
        const done = a.destination.deleteEverything();
        void a.destination.signOut();
        return done;
      })
      .catch((e: Error) => e);
    expect(await said).toMatchObject({ name: 'DriveError' });
    expect([(await rows(A)).length, inDrive().length]).toEqual([1, 2]);
  });

  it('leaves a take that was saved while the closing request was on its way', async () => {
    await save(A);
    await sync(A);
    when(isFlag, () =>
      A.run((a) =>
        a.storage.saveSessionWithAudio(
          mkSession('mid', '2020-01-01T00:00:00Z'),
          pcm(),
        ),
      ).then(() => {}),
    );
    await wipe(A);
    expect((await rows(A)).map((r) => r.id)).toEqual(['mid']);
    expect(await blobs(A)).toEqual(['mid']);
  });

  it('leaves what came while a sync was still running: a take with its recording, and no dead link', async () => {
    await save(A);
    await both();
    await save(B, 'b1');
    let ended: Promise<unknown> | undefined;
    const during = when(
      (c) => c.by === A && c.req.method === 'GET',
      async () => {
        ended = A.run((a) => a.destination.deleteEverything());
        await new Promise((r) => setTimeout(r, 20));
        await A.run((a) =>
          a.saving.saveTake(
            { keepRecordings: true, keepProgress: true, destinationId: '' },
            mkSession('since', '2026-01-01T00:00:00Z'),
            pcm(),
            a.destination.driveDestination,
          ),
        );
      },
    );
    let sent: string[] = [];
    w.watch = (c) => {
      if (isFlag(c)) sent = inDrive();
    };
    await sync(A);
    await w.do(A, () => ended);
    w.watch = () => {};
    expect(during()).toBe(true);
    expect(sent).toContain('recording/since');
    expect(inFolder()).toEqual([]);
    const audio = await blobs(A);
    expect(
      (await rows(A)).map((r) => [r.id, !!r.audio, audio.includes(r.id)]),
    ).toEqual([
      ['b1', false, false],
      ['since', true, true],
    ]);
  });

  it('leaves a recording that an import has given a session since', async () => {
    await save(A);
    const file = await backup(A);
    await deleteAudio(A);
    await sync(A);
    await lost(A, true);
    await restore(A, file);
    await sync(A);
    expect([await blobs(A), inFolder()]).toEqual([['s1'], []]);
  });

  it('a session whose recording is only in another account does not become one with a copy, whose delete would take it', async () => {
    await save(A);
    const file = await backup(A);
    await restore(B, edited(file));
    const [{ id }] = await rows(B);
    await signIn(B, 'Y');
    await move(B);
    expect(inDrive('Y')).toEqual([`progress/${id}`, `recording/${id}`]);
    await sync(A);
    await deleteAudio(A);
    await sync(A);
    await signOut(B);
    await signIn(B, 'X');
    await sync(B);
    expect(await rows(B)).toHaveLength(2);
    await deleteSession(A);
    await sync(A);
    await sync(B);
    await signOut(B);
    await signIn(B, 'Y');
    await sync(B);
    expect(inDrive('Y')).toEqual([`progress/${id}`, `recording/${id}`]);
    expect(await rows(B)).toMatchObject([{ id }]);
  });

  describe('with two accounts', () => {
    it('is not taken for finished in another account, chosen with or without signing out', async () => {
      for (const out of [true, false]) {
        await w.reset();
        await save(A);
        await sync(A);
        await lost(A, true);
        if (out) await signOut(A);
        else await w.reopen(A);
        await signIn(A, 'Y');
        await w.do(A, (a) => a.destination.syncNow({ interactive: true }));
        expect([notes(A), (await rows(A)).length]).toEqual([1, 1]);
        expect(await view(A)).not.toBe('Up to date');
        await signOut(A);
        await signIn(A, 'X');
        await sync(A);
        expect([notes(A), await rows(A), inDrive()]).toEqual([0, [], []]);
      }
    });

    it('finds out that another device has finished it, also after a new sign-in', async () => {
      await save(A);
      await both();
      await lost(A, true);
      await w.do(B, (a) => a.destination.syncNow());
      expect(inFolder()).toEqual([]);
      await w.reopen(A);
      expect(await rows(A)).toHaveLength(1);
      await sync(A);
      expect([notes(A), await rows(A)]).toEqual([0, []]);
    });

    it('one note for each: the second does not make the first forgotten', async () => {
      await save(A);
      await sync(A);
      await lost(A, true);
      await signOut(A);
      await signIn(A, 'Y');
      await sync(A);
      await save(A, 'y1');
      await sync(A);
      await lost(A, true);
      expect(notes(A)).toBe(2);
      await sync(A);
      expect([notes(A), inDrive('Y')]).toEqual([1, []]);
      expect(inDrive('X')).toHaveLength(2);
      await signIn(A, 'X');
      await sync(A);
      expect([notes(A), inDrive()]).toEqual([0, []]);
    });
  });

  it('asks for the account only while it is confirmed or unfinished, and only for its id', async () => {
    const asked: string[] = [];
    w.watch = (c) => {
      if (c.req.url.includes('/about')) asked.push(c.req.url);
    };
    await save(A);
    await both();
    await signOut(A);
    await signIn(A);
    await both();
    expect(asked).toEqual([]);
    w.google.fail({ when: '/about', status: 403 });
    await expect(wipe(A)).rejects.toMatchObject({ name: 'DriveError' });
    expect([notes(A), (await rows(A)).length, open().length]).toEqual([
      0, 1, 1,
    ]);
    await lost(A, false);
    expect(JSON.stringify(state(A))).not.toMatch(/account-X|example/);
    tokensEnd();
    await sync(A);
    const n = asked.length;
    await both();
    expect(asked).toHaveLength(n);
    expect(JSON.stringify(state(A))).not.toContain('account');
    expect(new Set(asked.map((u) => u.replace(/^.*\/about/, '')))).toEqual(
      new Set(['?fields=user(permissionId)']),
    );
    w.watch = () => {};
  });

  it('that is unfinished is never "Up to date", and Move does not say that all is there', async () => {
    await save(A);
    await sync(A);
    w.google.fail({
      when: (r) => r.method === 'DELETE',
      status: 403,
      times: Infinity,
    });
    expect((await wipe(A)).left).toBeTruthy();
    expect(await view(A)).toBe('1 change waiting');
    await w.do(A, (a) =>
      a.storage.saveSessionWithAudio(
        mkSession('n1', '2026-01-01T00:00:00Z'),
        pcm(),
      ),
    );
    w.google.faults = [];
    expect(await move(A)).not.toBe('done');
    expect(await move(A)).toBe('done');
    expect(inDrive()).toEqual(['progress/n1', 'recording/n1']);
  });

  it('is not said to be done while a list is old, and is done when it is said', async () => {
    const hadFlag = () => inFolder().some((f) => f.appProperties.closing);
    const noFlag = (f: DriveFile) => {
      delete f.appProperties.closing;
      return f;
    };
    for (const see of [noFlag, (f: DriveFile) => (isStore(f) ? f : null)]) {
      for (const n of [1, 2]) {
        await w.reset();
        await save(A);
        await save(A, 's2');
        await sync(A);
        const shown = oldLists(n, see, hadFlag);
        const { left } = await wipe(A);
        expect(shown()).toBe(n);
        expect(left ? 0 : inFolder().length).toBe(0);
      }
    }
    await save(A);
    await sync(A);
    oldLists(Infinity, noFlag, hadFlag);
    expect((await wipe(A)).left).toBeTruthy();
    w.effect = plainEffect;
    await sync(A);
    expect(inFolder()).toEqual([]);
  });

  it('closes both stores of two devices that began at the same moment before it erases a file', async () => {
    await save(A);
    await signIn(A);
    await save(B, 's2');
    const other = w.google.drive('X');
    await sync(A);
    const [first] = inFolder().filter(isStore);
    other.files.set('another', {
      ...first,
      id: 'another',
      appProperties: { ...first.appProperties },
    });
    let still = 0;
    w.effect = (c) => {
      if (c.req.method === 'DELETE') still += open().length;
      // the check with a real account blocks this one request by its address
      expect(c.req.url.endsWith('fields=id,appProperties')).toBe(isFlag(c));
      return plainEffect.call(w, c);
    };
    await wipe(A);
    expect([still, inFolder()]).toEqual([0, []]);
  });

  it('takes along an upload that arrives after Drive was emptied, also when its device is cut off', async () => {
    for (const cut of [false, true]) {
      await w.reset();
      await save(A);
      await both();
      await signOut(B);
      await save(B, 's2');
      await signIn(B);
      let post: Call | undefined;
      w.effect = (c) => {
        if (c.by !== B || c.req.method !== 'POST' || post)
          return plainEffect.call(w, c);
        post = c;
        return async () => {
          await wipe(A);
          expect(inFolder()).toEqual([]);
          const answer = plainEffect.call(w, c);
          B.cut = cut;
          await answer();
        };
      };
      await w.do(B, (a) => a.destination.syncNow());
      w.effect = plainEffect;
      B.cut = false;
      if (cut) {
        expect(inFolder()).toHaveLength(1);
        await w.do(B, (a) => a.destination.syncNow());
      }
      expect(inFolder()).toEqual([]);
      // cut off, it cannot tell that from another account
      expect(state(B).lastError?.kind).toBe(cut ? 'account' : 'emptied');
      expect(await blobs(B)).toEqual(['s2']);
    }
  });

  it('on another device takes away what was waiting here: only Move sends it', async () => {
    await save(A);
    await both();
    await signOut(B);
    await save(B, 's2');
    await setGoal(B, goal('Waiting'));
    await wipe(A);
    await sync(B);
    await sync(B);
    expect(inDrive()).toEqual([]);
    expect(await blobs(B)).toEqual(['s2']);
    expect(goalOf(B)?.name).toBe('Waiting');
    await move(B);
    expect(inDrive()).toHaveLength(4);
  });
});

describe('a list that is out of date', () => {
  it('without the store does not make a device erase or send anything wrongly', async () => {
    await save(A);
    await sync(A);
    await save(A, 's2');
    await signOut(A);
    await signIn(A);
    const shown = oldLists(2, (f) => (isStore(f) ? null : f));
    await sync(A);
    expect(shown()).toBe(2);
    expect(inDrive()).toEqual([
      'progress/s1',
      'progress/s2',
      'recording/s1',
      'recording/s2',
    ]);
    expect(inFolder().filter(isStore)).toHaveLength(1);
  });

  it('that still shows the original does not cost a restored copy its recording', async () => {
    await save(A);
    const file = await backup(A);
    await sync(A);
    await restore(C, file);
    await takeOut(A, 'recording');
    const before = snapshot();
    await takeOut(A, 'progress');
    const [store] = inFolder().filter(isStore);
    const past = new Map(before).set(store.id, store);
    w.effect = (c) => {
      const d = w.google.drive('X');
      const real = d.files;
      if (c.req.url.includes('/files?')) d.files = past;
      try {
        return plainEffect.call(w, c);
      } finally {
        d.files = real;
      }
    };
    await move(C);
    w.effect = plainEffect;
    await sync(C);
    await both();
    expect(inDrive()).toHaveLength(2);
    expect(await rows(C)).toHaveLength(1);
  });

  it('that still shows a recording taken out does not cost the one here', async () => {
    await save(A);
    await save(B, 'other');
    await both();
    await signOut(A);
    await save(A, 's2');
    await signIn(A);
    let past: Map<string, DriveFile> | undefined;
    w.effect = (c) => {
      const d = w.google.drive('X');
      if (
        c.by !== A ||
        !c.req.url.includes('/files?') ||
        !fileOf('recording/s2')
      )
        return plainEffect.call(w, c);
      if (past) return plainEffect.call(w, c);
      const shot = snapshot();
      past = shot;
      return async () => {
        await takeOut(B, 'recording', 's2');
        const real = d.files;
        d.files = shot;
        const answer = plainEffect.call(w, c);
        d.files = real;
        await answer();
      };
    };
    await sync(A);
    expect(past).toBeDefined();
    expect(await blobs(A)).toEqual(['s2']);
  });

  it('that lacks a file does not send it twice or take its link away', async () => {
    await save(A);
    await sync(A);
    oldLists(Infinity, (f) => (f.appProperties.id === 's1' ? null : f));
    await sync(A);
    expect(await rows(A)).toMatchObject([{ audio: { bytes: 1600 } }]);
    w.effect = plainEffect;
    await sync(A);
    expect(inDrive()).toEqual(['progress/s1', 'recording/s1']);
  });

  describe('before the recording here goes', () => {
    /// A sends s1, and `act` happens after A has seen it in a list and before A lets go of its recording.
    const between = async (act: () => Promise<unknown>) => {
      await save(B, 'b');
      await sync(B);
      await save(A);
      let done = false;
      w.effect = (c) => {
        const answer = plainEffect.call(w, c);
        if (
          done ||
          c.by !== A ||
          c.req.method !== 'GET' ||
          !c.req.url.includes('/files?') ||
          !fileOf('recording/s1')
        )
          return answer;
        done = true;
        return async () => {
          await act();
          w.effect = plainEffect;
          B.cut = false;
          await answer();
        };
      };
      await w.do(A, (a) => a.destination.syncNow({ interactive: true }));
      expect(done).toBe(true);
    };
    /// B is cut off right after its first change of a file.
    const cutAfterPatch = () => {
      const now = w.effect;
      w.effect = (c) => {
        const answer = plainEffect.call(w, c);
        if (c.by === B && /"(out|closing)":/.test(text(c))) B.cut = true;
        return answer;
      };
      return () => {
        w.effect = now;
      };
    };
    it('a file that says it is about to be erased does not count', async () => {
      await between(async () => {
        const back = cutAfterPatch();
        await takeOut(B, 'recording').catch(() => {});
        back();
        expect(fileOf('recording/s1').appProperties.out).toBe('removed');
      });
      await both();
      expect(await blobs(A)).toEqual(['s1']);
      expect(inDrive()).not.toContain('recording/s1');
    });
    it('a store that is being emptied does not count', async () => {
      await between(async () => {
        const back = cutAfterPatch();
        await wipe(B).catch(() => {});
        back();
        expect(inFolder().find(isStore)!.appProperties.closing).toBe('1');
      });
      await sync(B);
      expect(inDrive()).toEqual([]);
      expect(await blobs(A)).toEqual(['s1']);
    });
  });

  it('an answer about nothing is not "gone"', async () => {
    let places = 0;
    for (let at = 1; ; at++) {
      await w.reset();
      await save(A);
      await both();
      await save(A, 's2');
      let n = 0;
      w.effect = (c) => {
        const answer = plainEffect.call(w, c);
        if (
          c.req.method !== 'GET' ||
          !/\/files\/fid\w+\?fields/.test(c.req.url) ||
          ++n !== at
        )
          return answer;
        return () => {
          w['held'].delete(c.by);
          c.answer({
            status: 200,
            headers: { 'content-type': 'application/json' },
            body: '{}',
          });
        };
      };
      await w.do(A, (a) => a.destination.syncNow());
      w.effect = plainEffect;
      if (n < at) break;
      places++;
      await both();
      expect([at, inDrive().length, (await rows(B)).length]).toEqual([
        at,
        4,
        2,
      ]);
      expect((await rows(A)).filter((r) => r.audio)).toHaveLength(2);
    }
    expect(places).toBeGreaterThan(1);
  });

  it('says so when what is to be deleted from Drive is not there', async () => {
    await save(A);
    await sync(A);
    oldLists(1, (f) => (f.appProperties.id === 's1' ? null : f));
    await takeOut(A, 'recording'); // known by its file id
    expect(inDrive()).toEqual(['progress/s1']);
    await expect(takeOut(A, 'recording')).rejects.toThrow('Not found');
  });
});

describe('a recording has an id of its own', () => {
  it('no recording stays in Drive when the session that shows it is deleted', async () => {
    await save(A);
    const file = await backup(A);
    await restore(C, file);
    await signIn(C);
    // A sends the original, and is cut off before its recording
    await signIn(A);
    when(
      (c) => c.by === A && text(c).includes('"kind":"progress"'),
      () => {
        A.cut = true;
      },
    );
    await w.do(A, (a) => a.destination.syncNow());
    await move(C);
    A.cut = false;
    await sync(A);
    await sync(C);
    expect(await rows(C)).toHaveLength(1);
    expect(inDrive().filter((k) => k.startsWith('recording'))).toHaveLength(1);
    const [{ id }] = await rows(C);
    await deleteSession(C, id);
    await sync(C);
    expect(inDrive()).toEqual([]);
    await sync(A);
    expect([await rows(A), await blobs(A)]).toEqual([[], []]);
    expect(inDrive()).toEqual([]);
  });

  it('one that was deleted comes back with an import, and the session is not doubled', async () => {
    await save(A);
    const file = await backup(A);
    await both();
    await deleteAudio(A);
    await both();
    expect(await rows(B)).toMatchObject([{ id: 's1', audio: undefined }]);
    expect(await restore(A, file)).toBe(1);
    expect(await restore(A, file)).toBe(0);
    expect(await blobs(A)).toEqual(['s1']);
    // and on a device that never had the session
    await restore(C, file);
    await move(C);
    await move(A);
    await both();
    await sync(C);
    for (const b of [A, B, C])
      expect(await rows(b)).toMatchObject([
        { id: 's1', audio: { bytes: 1600 } },
      ]);
    expect(inDrive()).toHaveLength(2);
    expect(inDrive()).not.toContain('recording/s1');
  });

  it('is compared by its sound, not by its length: another one gets a session of its own', async () => {
    for (const checksums of [true, false]) {
      await w.reset();
      w.google.drive('X').checksums = checksums;
      await save(A);
      const file = edited(await backup(A));
      await sync(A);
      await restore(C, file);
      await move(C);
      await sync(C);
      await sync(A);
      const first = () =>
        inFolder()
          .filter((f) => f.appProperties.kind === 'recording')
          .map((f) => new Int16Array(f.bytes.slice().buffer)[0])
          .sort((a, b) => a - b);
      expect(first()).toEqual([-400, 77]);
      for (const b of [A, C]) {
        const list = await rows(b);
        expect(list).toHaveLength(2);
        const sounds = await Promise.all(
          list.map((r) =>
            w.do(b, async (a) => (await a.storage.loadAudio(r.id))!.pcm[0]),
          ),
        );
        expect(sounds.sort((x, y) => x - y)).toEqual([-400, 77]);
      }
    }
  });

  it('two different ones here both stay when their sessions become one before they are sent', async () => {
    await keepRecordings(A, false);
    await save(A);
    await A.run(async (a) => {
      const { audio: _, ...row } = (await (
        await a.storage.db()
      ).get('sessions', 's1'))!;
      await a.storage.saveSessionWithAudio(
        { ...row, id: 'x1', origin: 's1' } as Session,
        new Int16Array(800).fill(77),
      );
      a.sync.enroll('progress', 'x1');
    });
    await sync(A);
    const sounds = await A.run(async (a) =>
      (await (await a.storage.db()).getAll('audio')).map((r) => r.pcm[0]),
    );
    expect(sounds.sort((x, y) => x - y)).toEqual([-400, 77]);
  });

  it('another one that is still on its way: its session is no copy of the original, on any device', async () => {
    await save(A);
    const file = edited(await backup(A));
    await both();
    await restore(C, file);
    const [{ id }] = await rows(C);
    when(
      (c) => c.by === C && text(c).includes('"kind":"progress"'),
      () => {
        C.cut = true;
      },
    );
    await move(C);
    await both();
    expect(inDrive()).toEqual(
      [`progress/${id}`, 'progress/s1', 'recording/s1'].sort(),
    );
    // the original is deleted while C is away
    await deleteSession(B);
    await both();
    C.cut = false;
    await sync(C);
    await both();
    expect(inDrive()).toEqual([`progress/${id}`, `recording/${id}`]);
    expect(await rows(C)).toHaveLength(1);
  });

  it('one that was announced and then deleted does not keep a copy apart for ever', async () => {
    await save(C);
    const file = await backup(C);
    when(
      (c) => c.by === C && text(c).includes('"kind":"progress"'),
      () => {
        C.cut = true;
      },
    );
    await w.do(C, (a) => a.destination.syncNow({ interactive: true }));
    expect(inDrive()).toEqual(['progress/s1']);
    await deleteAudio(C);
    C.cut = false;
    await sync(C); // the last time C is used
    await restore(B, file);
    await move(B);
    await sync(B);
    expect(await rows(B)).toMatchObject([{ id: 's1' }]);
    expect(inDrive()).toHaveLength(2);
  });

  it('another one that an import gives a copy which had become one with the original gets a session of its own', async () => {
    for (const alsoHere of [false, true]) {
      await w.reset();
      await save(A);
      const file = await backup(A);
      // without its recording in Drive, an import can bring that one back here
      if (alsoHere) await keepRecordings(A, false);
      await sync(A);
      await restore(C, file);
      const [{ id }] = await rows(C);
      const its = await backup(C);
      await C.run((a) => a.storage.deleteAllAudio());
      // C says that its copy goes on as the original, and is cut off
      C.run((a) => a.sync.enroll('progress', id));
      const { hash } = fileOf('progress/s1').appProperties;
      when(
        (c) => c.by === C && text(c).includes('"kind":"progress"'),
        () => {
          fileOf('progress/s1').appProperties.hash = hash;
        },
      );
      fileOf('progress/s1').appProperties.hash = 'other';
      const marked = () =>
        inFolder().some((f) => f.appProperties.why === 'copy');
      C.start((a) => a.destination.syncNow({ interactive: true }));
      while (!marked()) {
        await w.quiet();
        await w.effect(w.waiting[0])();
      }
      await w.reopen(C);
      expect((await rows(C)).map((x) => x.id).sort()).toEqual(
        [id, 's1'].sort(),
      );
      expect(await restore(C, edited(its))).toBe(1);
      if (alsoHere) expect(await restore(C, file)).toBe(1);
      expect(await blobs(C)).toContain(id);
      await move(C);
      if (alsoHere) await keepRecordings(A, true);
      await both();
      expect(await rows(C)).toHaveLength(2);
      expect(
        inFolder()
          .filter((f) => f.appProperties.kind === 'recording')
          .map((f) => new Int16Array(f.bytes.slice().buffer)[0])
          .sort((a, b) => a - b),
      ).toEqual([-400, 77]);
    }
  });

  it('two different ones that two devices send for one session at the same moment both stay, in a session each', async () => {
    await save(A);
    const file = await backup(A);
    await both();
    await deleteAudio(A);
    await both();
    await signOut(A);
    await signOut(B);
    await restore(A, file);
    await restore(B, edited(file));
    await A.run((a) => a.sync.chooseAll());
    await B.run((a) => a.sync.chooseAll());
    await signIn(A);
    // B sends its recording between A's last list and A's upload
    when(
      (c) =>
        c.by === A &&
        c.req.method === 'POST' &&
        text(c).includes('"kind":"recording"'),
      async () => {
        await sync(B);
      },
    );
    await sync(A);
    await both();
    expect(await rows(A)).toHaveLength(2);
    expect(await rows(B)).toHaveLength(2);
    expect(inDrive()).toHaveLength(4);
  });

  it('kept without results and deleted here before it went up leaves nothing in Drive', async () => {
    await save(A, 's1', { keepProgress: false });
    when(
      (c) => text(c).includes('"kind":"progress"'),
      () => {
        A.cut = true;
      },
    );
    await w.do(A, (a) => a.destination.syncNow({ interactive: true }));
    expect(inDrive()).toEqual(['progress/s1']);
    A.cut = false;
    await w.do(A, (a) => a.storage.deleteAllAudio());
    await sync(A);
    expect(inDrive()).toEqual([]);
  });
});

describe('Move', () => {
  it('sends what was taken out of Drive, also on a device that has not heard of that', async () => {
    await save(A);
    await sync(A);
    await sync(B);
    await signOut(B);
    await takeOut(A, 'progress');
    await signIn(B);
    await move(B);
    expect(inDrive()).toEqual(['progress/s1', 'recording/s1']);
  });
});

describe('a goal set on two devices', () => {
  it('one gives way, and the notice says so until it is read', async () => {
    await setGoal(A, goal('Phone'));
    await sync(A);
    await setGoal(B, goal('Laptop'));
    await sync(B);
    await sync(B);
    expect(goalOf(B)?.name).toBe('Phone');
    expect(B.app.ui.driveUi.conflicts).toBe(1);
    expect(A.app.ui.driveUi.conflicts).toBe(0);
  });

  it('also when both edited the same one', async () => {
    await setGoal(A, goal('Goal'));
    await both();
    await signOut(B);
    await setGoal(B, { ...goalOf(B)!, name: 'Edited on B' });
    await setGoal(B, { ...goalOf(B)!, name: 'Edited on B again' });
    await setGoal(A, { ...goalOf(A)!, name: 'Edited on A' });
    await both();
    for (const b of [A, B]) expect(goalOf(b)?.name).toBe('Edited on A');
    expect(B.app.ui.driveUi.conflicts).toBe(1);
  });
});

describe('what the screen says', () => {
  const said = (b: Browser, id = 's1') =>
    b.run(async (a) => {
      await a.ui.refreshDriveUi();
      return [a.ui.syncView().title, await a.ui.takeSync(id)];
    });
  it('a session is not "in Drive" after Drive was emptied elsewhere', async () => {
    await save(A);
    await both();
    expect(await said(B)).toEqual(['Up to date', 'synced']);
    await wipe(A);
    await w.do(B, (a) => a.destination.syncNow());
    expect(await said(B)).toEqual(['Last sync failed', 'failed']);
    await signOut(B);
    expect((await said(B))[1]).toBe('waiting');
    await sync(B);
    expect((await said(B))[1]).toBe('waiting');
  });

  it('nor after it was taken out here and the sync that follows did not run', async () => {
    await save(A);
    await sync(A);
    when(
      (c) => c.req.method === 'DELETE',
      () => A.run((a) => a.destination.signOut()),
    );
    await expect(takeOut(A, 'progress')).rejects.toThrow('Sign in');
    expect(inDrive()).toEqual(['recording/s1']);
    expect((await said(A))[1]).not.toBe('synced');
  });

  it('Move is done only when Drive has every file, asked for by its id', async () => {
    await save(A, 's1', { drive: false });
    await signIn(A);
    expect(await move(A)).toBe('done');
    // another device takes it out at the end of the next one
    let lists = 0;
    w.effect = (c) => {
      const answer = plainEffect.call(w, c);
      if (c.by === A && c.req.url.includes('/files?') && ++lists === 2)
        return async () => {
          for (const f of inFolder())
            if (f.appProperties.id === 's1')
              w.google.drive('X').files.delete(f.id);
          await answer();
        };
      return answer;
    };
    expect(await move(A)).toBe('failed');
    expect(lists).toBeGreaterThan(1);
  });

  it('a recording kept alone is offered for Move when recordings may not go up by themselves', async () => {
    await save(A, 's1', { keepProgress: false });
    await keepRecordings(A, false);
    await sync(A);
    expect(inDrive()).toEqual([]);
    const offer = () =>
      A.run(async (a) => {
        await a.ui.refreshDriveUi();
        return [a.ui.driveUi.pending, { ...a.ui.driveUi.movable }];
      });
    expect(await offer()).toEqual([0, { sessions: 0, recordings: 1 }]);
    expect(await move(A)).toBe('done');
    expect(inDrive()).toEqual(['progress/s1', 'recording/s1']);
    expect(await offer()).toEqual([0, { sessions: 0, recordings: 0 }]);
  });
});
