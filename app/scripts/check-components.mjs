// Component check, part of `npm run check`: screens are built from the primitives of src/design, and a component's styles
// stay inside it. Outside src/design it reports:
//   raw-button    a <button> element instead of Button, IconButton, RoundButton, Chip, ...
//   raw-primitive an element that takes the class of a primitive (card, btn, iconbtn) instead of the component
//   leaking-style a selector that is :global from its first part on, so it matches in every component. Write
//                 `.own :global(.other)`, where `.own` is an element of the component itself.
//   css-import    a stylesheet, which is never scoped
// Exceptions are in check-components.allow.json as exact counts with a reason, so a new one fails and a removed one must
// be taken off the list.
// In every component, src/design too, it also reports a class in the markup that no style reaches: not the component's
// own <style> (which reaches its own elements only, not what it passes to another component), not a :global() selector
// and not a stylesheet. A class that is there for something else (a test hook, a script) is listed with the reason in
// check-components.classes.json.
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
    else
      for (const [k, v] of Object.entries(node))
        if (k !== 'metadata') strings(v, out);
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

const isGlobal = (s) => s.type === 'PseudoClassSelector' && s.name === 'global';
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

/// The class names a `class` expression can produce. A piece glued to a value (`tone-{x}`) is not a whole name.
function classNames(e, out = []) {
  if (!e) return out;
  const words = (text, gluedStart, gluedEnd) => {
    const w = text.split(/\s+/);
    if (gluedStart) w.shift();
    if (gluedEnd) w.pop();
    out.push(...w.filter(Boolean));
  };
  const parts = (list, isText, text, value) =>
    list.forEach((p, i) => {
      if (!isText(p)) return classNames(value(p), out);
      const t = text(p);
      words(t, i > 0 && /^\S/.test(t), i < list.length - 1 && /\S$/.test(t));
    });
  if (Array.isArray(e))
    parts(
      e,
      (p) => p.type === 'Text',
      (p) => p.data,
      (p) => p.expression,
    );
  else if (e.type === 'ExpressionTag') classNames(e.expression, out);
  else if (e.type === 'Literal' && typeof e.value === 'string') words(e.value);
  else if (e.type === 'TemplateLiteral')
    parts(
      e.quasis.flatMap((q, i) => [q, ...e.expressions.slice(i, i + 1)]),
      (p) => p.type === 'TemplateElement',
      (p) => p.value.raw,
      (p) => p,
    );
  else if (e.type === 'ConditionalExpression')
    [e.consequent, e.alternate].forEach((n) => classNames(n, out));
  else if (e.type === 'LogicalExpression')
    (e.operator === '&&' ? [e.right] : [e.left, e.right]).forEach((n) =>
      classNames(n, out),
    );
  else if (e.type === 'BinaryExpression' && e.operator === '+')
    [e.left, e.right].forEach((n) => classNames(n, out));
  else if (e.type === 'ArrayExpression')
    e.elements.forEach((n) => classNames(n, out));
  else if (e.type === 'ObjectExpression')
    for (const p of e.properties)
      if (p.type === 'Property') out.push(p.key.name ?? String(p.key.value));
  return out;
}

/// The classes a stylesheet's selectors name, split into those of this component and those that match anywhere.
function styledClasses(sheet, allGlobal, own, global) {
  const selector = (node, isGlobal) => {
    // `:global .a` and `:global { .a {} }`: everything from the bare `:global` on matches anywhere
    let g = isGlobal;
    for (const relative of node.children)
      for (const s of relative.selectors) {
        if (s.type === 'PseudoClassSelector' && s.name === 'global' && !s.args)
          g = true;
        else if (s.type === 'ClassSelector') (g ? global : own).add(s.name);
        else if (s.type === 'PseudoClassSelector' && s.args)
          for (const c of s.args.children)
            selector(c, g || s.name === 'global');
      }
    return g;
  };
  const walk = (nodes, isGlobal) => {
    for (const n of nodes) {
      if (n.type === 'Rule') {
        const inner = n.prelude.children.map((c) => selector(c, isGlobal));
        walk(n.block.children, inner.every(Boolean));
      } else if (n.type === 'Atrule' && n.block && !/keyframes$/.test(n.name))
        walk(n.block.children, isGlobal);
    }
  };
  walk(sheet.children, allGlobal);
}

/// Classes used in the markup of `components` (`{ file: source }`) that neither the component nor a global style names.
/// `sheets` are the sources of the .css files, which match anywhere once loaded.
export function unstyledClasses(components, sheets) {
  const global = new Set();
  for (const css of sheets)
    styledClasses(
      parse(`<style>${css}</style>`, { modern: true }).css,
      true,
      global,
      global,
    );
  const files = Object.entries(components).map(([file, source]) => {
    const ast = parse(source, { modern: true });
    const own = new Set();
    if (ast.css) styledClasses(ast.css, false, own, global);
    const used = [];
    const markup = (node) => {
      if (Array.isArray(node)) return node.forEach(markup);
      if (!node || typeof node !== 'object') return;
      // a component's element is not this component's: its scoped styles do not reach it
      const element = ['RegularElement', 'SvelteElement'].includes(node.type);
      for (const a of node.attributes ?? []) {
        const names =
          a.type === 'ClassDirective'
            ? [a.name]
            : a.type === 'Attribute' && a.name === 'class' && a.value !== true
              ? classNames(a.value)
              : [];
        const line = source.slice(0, a.start).split('\n').length;
        for (const name of names) used.push({ name, line, element });
      }
      for (const [k, v] of Object.entries(node))
        if (k !== 'metadata' && k !== 'attributes') markup(v);
    };
    markup(ast.fragment);
    return { file, own, used };
  });
  // only now is every :global() of every component known
  return files.flatMap(({ file, own, used }) =>
    used
      .filter((u) => !global.has(u.name) && !(u.element && own.has(u.name)))
      .map((u) => ({ file, line: u.line, name: u.name })),
  );
}

/// Compare the unstyled classes with the allow-list (`{ file: { class: reason } }`); returns what is wrong, in words.
export function compareClasses(found, allow) {
  const problems = found
    .filter((f) => !allow[f.file]?.[f.name])
    .map(
      (f) =>
        `${f.file}: line ${f.line}: class "${f.name}" has no style that reaches it`,
    );
  for (const [file, names] of Object.entries(allow))
    for (const name of Object.keys(names))
      if (!found.some((f) => f.file === file && f.name === name))
        problems.push(
          `${file}: class "${name}" is in check-components.classes.json but is not unstyled: take it off`,
        );
  return problems;
}

/// The unstyled classes of every .svelte file under `src`.
export function checkClasses(src) {
  const components = {};
  const sheets = [];
  for (const name of readdirSync(src, { recursive: true })) {
    const read = () => readFileSync(join(src, name), 'utf8');
    if (name.endsWith('.svelte'))
      components[name.replaceAll('\\', '/')] = read();
    else if (name.endsWith('.css')) sheets.push(read());
  }
  return unstyledClasses(components, sheets);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const app = resolve(import.meta.dirname, '..');
  const byFile = checkFolder(join(app, 'src'));
  if (process.argv.includes('--list')) {
    for (const [file, found] of Object.entries(byFile))
      for (const f of found)
        console.log(`${file}:${f.line} ${f.rule} ${f.what}`);
    for (const f of checkClasses(join(app, 'src')))
      console.log(`${f.file}:${f.line} unstyled-class ${f.name}`);
  } else {
    const read = (name) =>
      JSON.parse(readFileSync(join(import.meta.dirname, name)));
    const problems = [
      ...compare(byFile, read('check-components.allow.json')),
      ...compareClasses(
        checkClasses(join(app, 'src')),
        read('check-components.classes.json'),
      ),
    ];
    if (problems.length) {
      console.error(
        `${problems.join('\n')}\nUse the primitives in src/design, and scope styles to the component (scripts/check-components.mjs).`,
      );
      process.exit(1);
    }
    console.log('components: ok');
  }
}
