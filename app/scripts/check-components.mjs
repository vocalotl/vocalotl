// Component check, part of `npm run check`: screens are built from the primitives of src/design, and a component's styles
// stay inside it. Outside src/design it reports:
//   raw-button    a <button> element instead of Button, IconButton, RoundButton, Chip, ...
//   raw-primitive an element that takes the class of a primitive (card, btn, iconbtn) instead of the component
//   leaking-style a selector that is :global from its first part on, so it matches in every component. Write
//                 `.own :global(.other)`, where `.own` is an element of the component itself.
//   css-import    a stylesheet, which is never scoped
// Exceptions are in check-components.allow.json as exact counts with a reason, so a new one fails and a removed one must
// be taken off the list.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'svelte/compiler';

const PRIMITIVE_CLASSES = new Set(['card', 'btn', 'iconbtn']);

/// Every string an attribute value can put into `class`: plain text and the strings of its expressions.
function strings(node, out = []) {
  if (Array.isArray(node)) for (const n of node) strings(n, out);
  else if (node && typeof node === 'object') {
    if (node.type === 'Text') out.push(node.data);
    else if (node.type === 'Literal') out.push(String(node.value));
    else if (node.type === 'TemplateElement') out.push(node.value.raw);
    else for (const [k, v] of Object.entries(node)) if (k !== 'metadata') strings(v, out);
  }
  return out;
}

function classTokens(element) {
  const out = [];
  for (const a of element.attributes ?? []) {
    if (a.type === 'ClassDirective') out.push(a.name);
    if (a.type === 'Attribute' && a.name === 'class')
      out.push(...strings(a.value).flatMap((s) => s.split(/\s+/)));
  }
  return out;
}

const isGlobal = (s) =>
  s.type === 'PseudoClassSelector' && s.name === 'global';
/// A selector with a compound that Svelte scopes, such as the `.own` of `.own > :global(.other)`.
const isScoped = (selector) =>
  selector.children.some(
    (part) =>
      !part.selectors.some(isGlobal) ||
      part.selectors.some((s) =>
        ['ClassSelector', 'IdSelector', 'AttributeSelector'].includes(s.type),
      ),
  );

/// All findings in one .svelte source: `{ rule, line, what }`.
export function checkSource(source) {
  const ast = parse(source, { modern: true });
  const found = [];
  const add = (rule, node, what) =>
    found.push({
      rule,
      line: source.slice(0, node.start).split('\n').length,
      what,
    });

  const markup = (node) => {
    if (Array.isArray(node)) return node.forEach(markup);
    if (!node || typeof node !== 'object') return;
    if (node.type === 'RegularElement' && node.name === 'button')
      add('raw-button', node, '<button>');
    if (node.type === 'SvelteElement' && strings(node.tag).includes('button'))
      add('raw-button', node, '<svelte:element this="button">');
    if (node.attributes) {
      const hit = classTokens(node).find((c) => PRIMITIVE_CLASSES.has(c));
      if (hit) add('raw-primitive', node, `<${node.name} class="${hit}">`);
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'metadata') markup(v);
  };
  markup(ast.fragment);

  const styles = (nodes, inScope) => {
    for (const n of nodes) {
      if (n.type === 'Atrule') {
        if (/keyframes$/.test(n.name) && n.prelude.startsWith('-global-'))
          add('leaking-style', n, `@${n.name} ${n.prelude}`);
        else if (n.block && !/keyframes$/.test(n.name))
          styles(n.block.children, inScope);
      } else if (n.type === 'Rule') {
        const leaks = inScope
          ? []
          : n.prelude.children.filter((s) => !isScoped(s));
        for (const s of leaks)
          add('leaking-style', s, source.slice(s.start, s.end));
        styles(n.block.children, inScope || !leaks.length);
      }
    }
  };
  if (ast.css) styles(ast.css.children, false);

  for (const script of [ast.module, ast.instance])
    for (const n of script?.content.body ?? [])
      if (n.type === 'ImportDeclaration' && /\.css$/.test(n.source.value))
        add('css-import', n, n.source.value);
  return found;
}

/// Compare findings per file with the allow-list; returns what is wrong, in words.
export function compare(byFile, allow) {
  const problems = [];
  const files = new Set([...Object.keys(byFile), ...Object.keys(allow)]);
  for (const file of [...files].sort()) {
    const found = byFile[file] ?? [];
    const allowed = allow[file] ?? {};
    const rules = new Set([
      ...found.map((f) => f.rule),
      ...Object.keys(allowed).filter((r) => r !== 'why'),
    ]);
    for (const rule of rules) {
      const hits = found.filter((f) => f.rule === rule);
      const max = allowed[rule] ?? 0;
      if (hits.length > max)
        problems.push(
          `${file}: ${hits.length} ${rule}, ${max} allowed`,
          ...hits.map((h) => `  line ${h.line}: ${h.what}`),
        );
      else if (hits.length < max)
        problems.push(
          `${file}: ${hits.length} ${rule}, but check-components.allow.json says ${max}: lower it`,
        );
    }
    if (allow[file] && !allowed.why) problems.push(`${file}: no reason given`);
  }
  return problems;
}

/// The .svelte files outside src/design, with their findings.
export function checkFolder(src) {
  const byFile = {};
  for (const name of readdirSync(src, { recursive: true })) {
    if (!name.endsWith('.svelte')) continue;
    const file = relative(src, join(src, name)).replaceAll('\\', '/');
    if (file.startsWith('design/')) continue;
    const found = checkSource(readFileSync(join(src, name), 'utf8'));
    if (found.length) byFile[file] = found;
  }
  return byFile;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const app = resolve(import.meta.dirname, '..');
  const byFile = checkFolder(join(app, 'src'));
  if (process.argv.includes('--list')) {
    for (const [file, found] of Object.entries(byFile))
      for (const f of found) console.log(`${file}:${f.line} ${f.rule} ${f.what}`);
  } else {
    const allow = JSON.parse(
      readFileSync(join(import.meta.dirname, 'check-components.allow.json')),
    );
    const problems = compare(byFile, allow);
    if (problems.length) {
      console.error(
        `${problems.join('\n')}\nUse the primitives in src/design, and scope styles to the component (scripts/check-components.mjs).`,
      );
      process.exit(1);
    }
    console.log('components: ok');
  }
}
