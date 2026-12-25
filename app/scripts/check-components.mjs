// Component check, part of `npm run check`: screens are built from the primitives of src/design and its tokens. The rules
// are in component-rules.mjs; docs/design/components.md says what each means. Every finding fails, with its line.
//   check-components.mjs [text]   only the findings that contain the text ("Live.svelte", "look")
import { readdirSync, readFileSync } from 'node:fs';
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

/// Every finding as a line of words.
export function report(byFile) {
  return Object.entries(byFile).flatMap(([file, found]) =>
    found.map(
      (f) => `${file}:${f.line} ${f.rule} ${f.what} (${RULES[f.rule]})`,
    ),
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const found = report(
    checkFolder(join(resolve(import.meta.dirname, '..'), 'src')),
  ).filter((line) => line.includes(process.argv[2] ?? ''));
  if (found.length) {
    console.error(
      [
        ...found,
        'Build screens from src/design. The rules: docs/design/components.md',
      ].join('\n'),
    );
    process.exit(1);
  }
  console.log('components: ok');
}
