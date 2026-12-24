// Component check, part of `npm run check`: screens are built from the primitives of src/design and its tokens. The rules
// are in component-rules.mjs; docs/design/components.md says what each means and when it reaches zero.
//
// There are no exceptions. What is not moved yet is counted per file and rule in check-components.counts.json, and a
// count only goes down: one more finding than counted fails, and so does one fewer until the count is lowered.
//   npm run check:lower               lowers the counts to what is there; it never raises one
//   npm run check:list -- [text]      every finding with its line, or those that contain the text ("Live.svelte", "look")
//   npm run check:list -- --totals    how many findings each rule has
//   check-components.mjs --since REF  fails if a rule's total is higher than in that commit (CI)
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  checkSource,
  customProperties,
  primitiveClasses,
  readTokens,
  RULES,
  unstyledClasses,
} from './component-rules.mjs';

const TOKENS = 'design/tokens.css';

/// The findings of every component and stylesheet under `src`: `{ file: [{ rule, line, what }] }`.
export function checkFolder(src) {
  const files = {};
  for (const name of readdirSync(src, { recursive: true }).sort())
    if (/\.(svelte|css)$/.test(name))
      files[name.replaceAll('\\', '/')] = readFileSync(join(src, name), 'utf8');
  const { [TOKENS]: tokensCss, ...rest } = files;
  const inDesign = (f) => f.startsWith('design/');
  const components = Object.fromEntries(
    Object.entries(rest).filter(([f]) => f.endsWith('.svelte')),
  );
  const options = {
    tokens: readTokens(tokensCss),
    local: new Set(Object.values(rest).flatMap(customProperties)),
    primitives: primitiveClasses(
      Object.entries(components)
        .filter(([f]) => inDesign(f))
        .map(([, source]) => source),
      rest['design/base.css'],
    ),
  };
  const byFile = {};
  for (const [file, source] of Object.entries(rest))
    byFile[file] = checkSource(source, {
      ...options,
      design: inDesign(file),
      css: file.endsWith('.css'),
    });
  const sheets = Object.entries(files)
    .filter(([f]) => f.endsWith('.css'))
    .map(([, source]) => source);
  for (const { file, line, name } of unstyledClasses(components, sheets))
    byFile[file].push({ rule: 'unstyled-class', line, what: name });
  return byFile;
}

/// `{ file: { rule: count } }`, in the order of RULES, without zeros.
export function count(byFile) {
  const counts = {};
  for (const file of Object.keys(byFile).sort()) {
    const n = Object.keys(RULES)
      .map((rule) => [rule, byFile[file].filter((f) => f.rule === rule).length])
      .filter(([, k]) => k);
    if (n.length) counts[file] = Object.fromEntries(n);
  }
  return counts;
}

/// What differs from the counts, in words.
export function compare(byFile, counts) {
  const problems = [];
  const now = count(byFile);
  for (const file of new Set([...Object.keys(now), ...Object.keys(counts)]))
    for (const rule of new Set([
      ...Object.keys(now[file] ?? {}),
      ...Object.keys(counts[file] ?? {}),
    ])) {
      const is = now[file]?.[rule] ?? 0;
      const was = counts[file]?.[rule] ?? 0;
      if (is > was)
        problems.push(
          `${file}: ${is} ${rule}, ${was} counted (${RULES[rule]})`,
          ...byFile[file]
            .filter((f) => f.rule === rule)
            .map((f) => `  line ${f.line}: ${f.what}`),
        );
      else if (is < was)
        problems.push(
          `${file}: ${is} ${rule}, ${was} counted: run npm run check:lower`,
        );
    }
  return problems;
}

/// The counts with every number lowered to what is there now. A number is never raised.
export function lower(byFile, counts) {
  const now = count(byFile);
  const out = {};
  for (const [file, was] of Object.entries(counts)) {
    const n = Object.entries(was)
      .map(([rule, k]) => [rule, Math.min(k, now[file]?.[rule] ?? 0)])
      .filter(([, k]) => k);
    if (n.length) out[file] = Object.fromEntries(n);
  }
  return out;
}

export function totals(counts) {
  const sum = Object.fromEntries(Object.keys(RULES).map((r) => [r, 0]));
  for (const n of Object.values(counts))
    for (const [rule, k] of Object.entries(n)) sum[rule] = (sum[rule] ?? 0) + k;
  return sum;
}

/// The rules whose total rose from one set of counts to the next, in words.
export function risen(before, after) {
  const was = totals(before);
  return Object.entries(totals(after))
    .filter(([rule, k]) => rule in was && k > was[rule])
    .map(([rule, k]) => `${rule}: ${was[rule]} before, ${k} now`);
}

/// One line per rule, so that two people who work on different files do not conflict.
export const write = (counts) => `${JSON.stringify(counts, null, 2)}\n`;

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const app = resolve(import.meta.dirname, '..');
  const path = join(import.meta.dirname, 'check-components.counts.json');
  const counts = existsSync(path) ? JSON.parse(readFileSync(path)) : {};
  const [option, argument] = process.argv.slice(2);
  const fail = (lines) => {
    console.error(lines.join('\n'));
    process.exit(1);
  };

  if (option === '--since') {
    let before;
    try {
      const old = execFileSync(
        'git',
        ['show', `${argument}:app/scripts/check-components.counts.json`],
        { stdio: ['ignore', 'pipe', 'ignore'] },
      );
      before = JSON.parse(old);
    } catch {
      console.log(`components: no counts in ${argument}, nothing to compare`);
      process.exit(0);
    }
    const up = risen(before, counts);
    if (up.length) fail(['The counts may only go down:', ...up]);
    console.log(`components: no count rose since ${argument}`);
    process.exit(0);
  }

  const byFile = checkFolder(join(app, 'src'));
  if (option === '--list' && argument === '--totals')
    console.table(totals(count(byFile)));
  else if (option === '--list') {
    for (const [file, found] of Object.entries(byFile))
      for (const f of found) {
        const line = `${file}:${f.line} ${f.rule} ${f.what}`;
        if (line.includes(argument ?? '')) console.log(line);
      }
  } else if (option === '--lower')
    writeFileSync(path, write(lower(byFile, counts)));
  else {
    const problems = compare(byFile, counts);
    if (problems.length)
      fail([
        ...problems,
        'Build screens from src/design. The rules: docs/design/components.md',
      ]);
    const left = Object.values(totals(counts)).reduce((a, b) => a + b, 0);
    console.log(`components: ok, ${left} left to move`);
  }
}
