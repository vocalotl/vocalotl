// "Deletes and the cloud" (docs/architecture.md), case by case, on up to three devices and two Google accounts. Each
// case is a way data was once lost, or came back, or could. Synthetic data only.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  Browsers,
  type Browser,
  type Call,
} from '../../../e2e/support/browsers';
import { newGoal, setAim } from '../goal';
import type { StoredRow } from '../storage';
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

  it('files that vanished from Drive without a mark are sent again', async () => {
    await save(A);
    keepRecordings(A, false);
    await sync(A);
    const files = w.google.drive('X').files;
    files.delete(fileOf('progress/s1').id);
    await sync(A);
    expect(inDrive()).toEqual(['progress/s1']);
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
    expect(inDrive()).toEqual(['recording/s1']);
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
    await sync(A);
    await restore(B, file);
    const [{ id }] = await rows(B);
    when(
      (c) => c.req.method === 'POST' && text(c).includes('"kind":"progress"'),
      () => {
        B.cut = true;
      },
    );
    await move(B);
    expect(inDrive()).toContain(`progress/${id}`);
    await sync(A);
    await w.do(A, (a) => a.destination.deleteItem('recording', id));
    expect(inDrive()).toEqual(['progress/s1']);
    B.cut = false;
    await sync(B);
    expect(await blobs(B)).toHaveLength(1);
  });

  it('that holds a recording Drive does not have is kept beside it', async () => {
    await save(A);
    const file = await backup(A);
    await sync(A);
    await deleteAudio(A);
    await restore(B, file);
    await sync(B);
    expect(await blobs(B)).toHaveLength(1);
    expect(await rows(B)).toHaveLength(2);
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
  const wipe = (b: Browser) => w.do(b, (a) => a.destination.deleteEverything());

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
    expect(state(B).lastError?.kind).toBe('account');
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
});
