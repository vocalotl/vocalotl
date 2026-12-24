// Which reference clips the site deploys. The release named in data/clips/selection.json holds a clip for every voice of data/clips/selection.json, which can
// include voices excluded from the map since then (data/validation/exclusions.json). The app only plays the clips that
// reference.json names, so the build keeps exactly those: `prune` deletes the rest from the working copy (never from the
// release), `compareClips` checks that both sets are equal, and `compareMade` that the files are the ones chosen.
import fs from 'node:fs';
import path from 'node:path';

export const CLIP_FORMATS = { webm: 'webm', m4a: 'm4a' };

/** Clip names that reference.json refers to (its `clip` column, '' = no clip). */
export function referencedClips(reference) {
  return new Set(reference.clip.filter((c) => c !== ''));
}

/** Differences between the referenced names and the file names (without extension) found in one format folder. */
export function compareClips(referenced, deployed) {
  const have = new Set(deployed);
  return {
    unreferenced: [...have].filter((n) => !referenced.has(n)).sort(),
    missing: [...referenced].filter((n) => !have.has(n)).sort(),
  };
}

// The files are up to 0.11 s longer than their parts: the container counts in blocks.
const LENGTH_SLACK_S = 0.15;

/** Names of reference.json whose released clip (`made`, the release's clips.json) has other parts than the selection, or another length. */
export function compareMade(reference, selection, made) {
  const byName = (clips) =>
    new Map(Object.entries(clips).map(([k, c]) => [k.replace('/', '-'), c]));
  const chosen = byName(selection.clips);
  const released = byName(made.clips);
  return reference.clip.filter((name, i) => {
    if (name === '') return false;
    const c = chosen.get(name);
    const r = released.get(name);
    return !(
      c &&
      r &&
      c.parts.join() === r.parts.join() &&
      Math.abs(r.dur_s - reference.dur[i]) <= LENGTH_SLACK_S
    );
  });
}

function listClips(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(`.${ext}`))
    .map((f) => f.slice(0, -ext.length - 1));
}

/** Check (and with `prune`, first delete the unreferenced clips of) `<clipsDir>/<format>/`. Returns a report per format. */
export function checkClips(clipsDir, reference, { prune = false } = {}) {
  const referenced = referencedClips(reference);
  const report = {};
  for (const [dir, ext] of Object.entries(CLIP_FORMATS)) {
    const folder = path.join(clipsDir, dir);
    let { unreferenced, missing } = compareClips(
      referenced,
      listClips(folder, ext),
    );
    const removed = prune ? unreferenced : [];
    for (const n of removed) fs.rmSync(path.join(folder, `${n}.${ext}`));
    if (prune) unreferenced = [];
    report[dir] = {
      referenced: referenced.size,
      removed: removed.length,
      unreferenced,
      missing,
    };
  }
  return report;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  // node scripts/clips.mjs prune [clipsDir]   delete unreferenced clips, then check
  // node scripts/clips.mjs check [clipsDir] [clips.json]   check only (for example dist/clips), with the release's list also the lengths and parts
  const [mode = 'check', dir, madeFile] = process.argv.slice(2);
  const root = path.resolve(import.meta.dirname, '..');
  const clipsDir = path.resolve(dir ?? path.join(root, 'public/clips'));
  const reference = JSON.parse(
    fs.readFileSync(path.join(root, 'public/data/reference.json'), 'utf8'),
  );
  const report = checkClips(clipsDir, reference, { prune: mode === 'prune' });
  let bad = false;
  for (const [fmt, r] of Object.entries(report)) {
    console.log(
      `clips/${fmt}: ${r.referenced} referenced, ${r.removed} unreferenced removed, ${r.unreferenced.length} unreferenced left, ${r.missing.length} missing`,
    );
    if (r.unreferenced.length || r.missing.length) bad = true;
  }
  if (madeFile) {
    const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
    const other = compareMade(
      reference,
      read(path.join(root, '../data/clips/selection.json')),
      read(madeFile),
    );
    console.log(`clips: ${other.length} differ from the selection`);
    if (other.length) {
      console.error(
        `clips: run clips.yml, the release was not made from data/clips/selection.json: ${other.slice(0, 5).join(', ')}`,
      );
      process.exit(1);
    }
  }
  if (bad) {
    for (const [fmt, r] of Object.entries(report))
      console.error(
        `clips/${fmt}: unreferenced ${r.unreferenced.slice(0, 5).join(', ')}; missing ${r.missing.slice(0, 5).join(', ')}`,
      );
    console.error('clips: deployed clips and reference.json differ');
    process.exit(1);
  }
}
