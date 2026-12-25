// What the component check looks for (docs/design/components.md, "Rules"). Screens are built from the primitives of
// src/design, which own every look; a screen only places them. Each rule is a fact about the source that a reader can
// confirm at the line it names. Everything here is pure: source in, findings out. check-components.mjs reads the files
// and keeps the counts.
import { parse } from 'svelte/compiler';

/// Rules for screens: every component outside src/design.
export const SCREEN_RULES = {
  'raw-control': 'a control drawn by hand: use a primitive',
  'headless-import': 'bits-ui belongs in src/design',
  'raw-primitive': 'the class of a primitive on another element',
  'drawn-mark': 'a fixed-size svg drawn by hand: use an icon or a mark',
  look: 'a look set on a screen: colour, type, border, shadow or motion',
  'hover-style': 'hover and press belong to the primitive',
  'leaking-style': 'a selector that matches in other components',
  'css-import': 'a stylesheet is never scoped',
};
/// Rules for every component and stylesheet, src/design too.
export const TOKEN_RULES = {
  'typed-colour': 'a colour that is not a token',
  'typed-type': 'a type style that is not a token',
  'typed-radius': 'a corner that is not a token',
  'typed-shadow': 'a shadow that is not a token',
  'typed-motion': 'a duration or curve that is not a token',
  'typed-space': 'a space that is not a token',
  'typed-size': 'a size in pixels that is not an icon size (16, 20, 24)',
  'typed-breakpoint': 'a breakpoint that is not 640, 900 or 1024',
  'text-switch':
    'a layout that a script switches for large text: use a container query in rem',
  'token-name': 'an unknown or old token name, or a fallback for a token',
  'unstyled-class': 'a class that no style reaches',
};
export const RULES = { ...SCREEN_RULES, ...TOKEN_RULES };

const CONTROLS = new Set(
  'a button details dialog input select summary textarea'.split(' '),
);
const CONTROL_ROLES = new Set(
  'button checkbox combobox link menuitem option radio slider spinbutton switch tab textbox'.split(
    ' ',
  ),
);
/// Properties that place a thing. Any other property is a look.
const LAYOUT =
  /^(--.*|align-.*|aspect-ratio|bottom|box-sizing|clear|column.*|contain|container.*|content|direction|display|flex.*|float|gap|grid.*|height|hyphens|inset.*|justify-.*|left|list-style|margin.*|(min|max)-(width|height|inline-size|block-size)|(inline|block)-size|object-(fit|position)|order|overflow.*|padding.*|place-.*|pointer-events|position|right|row-gap|scroll.*|table-layout|text-(align|overflow|wrap)|top|touch-action|transform|translate|user-select|vertical-align|visibility|white-space|width|will-change|word-break|z-index)$/;
/// The same looks as attributes of an svg shape.
const PAINT =
  /^(fill|stroke|opacity|color|paint-order|(fill|stroke|font|letter)-.*)$/;
const BREAKPOINTS = new Set([639, 640, 899, 900, 1023, 1024]);
const ICON_SIZES = new Set([16, 20, 24]);

const COLOUR_PROP =
  /^(--.*|.*color|background.*|border.*|outline.*|fill|stroke|box-shadow|text-shadow)$/;
const COLOUR_VALUE =
  /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i;
const COLOUR_NAMES = new RegExp(
  `(?<![\\w-])(${'aqua black blue brown coral crimson cyan fuchsia gold gray green grey indigo ivory lime magenta maroon navy olive orange orchid pink plum purple red salmon silver tan teal tomato turquoise violet white yellow'
    .split(' ')
    .join('|')})(?![\\w-])`,
  'i',
);
const LENGTH = /(?<![\w.#-])-?(\d*\.)?\d+(px|rem|em)\b/g;
const isLength = (v) => [...v.matchAll(LENGTH)].some((m) => parseFloat(m[0]));
const NUMBER = /(?<![\w.#-])-?(\d*\.)?\d+(px|rem|em|%)?(?![\w.-])/g;
const isNumber = (v) => [...v.matchAll(NUMBER)].some((m) => parseFloat(m[0]));

/// The token rules that one declaration breaks. A dynamic part of the value is written as `{}`.
export function typedValues(property, value) {
  const p = property.toLowerCase();
  // what var() names is a token, whatever its fallback (that is `token-name`)
  const v = value.replace(/var\([^()]*(\([^()]*\)[^()]*)*\)/g, 'var()');
  const out = [];
  if (
    COLOUR_PROP.test(p) &&
    (COLOUR_VALUE.test(v) || (!p.startsWith('--') && COLOUR_NAMES.test(v)))
  )
    out.push('typed-colour');
  if (/^(font-size|font-weight|line-height|letter-spacing)$/.test(p))
    if (isNumber(v) || /\b(bold|bolder|lighter|small|large|medium)\b/.test(v))
      out.push('typed-type');
  if (/^font(-family)?$/.test(p) && !/^(var\(\)|inherit)$/.test(v.trim()))
    out.push('typed-type');
  if (/^border-.*radius$/.test(p) && isNumber(v)) out.push('typed-radius');
  if (/^(box|text)-shadow$/.test(p) && isLength(v)) out.push('typed-shadow');
  if (
    /^(transition|animation)/.test(p) &&
    /(?<![\w-])(\d*\.)?\d+m?s\b|cubic-bezier\(|\bsteps\(|(?<![\w-])(linear|ease(-in)?(-out)?)(?![\w-])/.test(
      v,
    )
  )
    out.push('typed-motion');
  if (/^(margin|padding|gap|row-gap|column-gap)/.test(p) && isLength(v))
    out.push('typed-space');
  return out;
}

/// Every string an attribute value can take: plain text and the strings and numbers of its expressions.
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
/// The text of an attribute with `{}` in place of each value that is only known when it runs.
function text(value) {
  if (value === true || !value) return '';
  if (Array.isArray(value)) return value.map(text).join('');
  if (value.type === 'Text') return value.data;
  if (value.type === 'ExpressionTag') return text(value.expression);
  if (value.type === 'Literal') return String(value.value);
  if (value.type === 'TemplateLiteral')
    return value.quasis.map((q) => q.value.raw).join('{}');
  return '{}';
}
const attribute = (node, name) =>
  node.attributes?.find((a) => a.type === 'Attribute' && a.name === name);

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
const isKeyframes = (n) => n.type === 'Atrule' && /keyframes$/.test(n.name);

/// Calls `visit(node)` for every node of the markup.
function walk(node, visit) {
  if (Array.isArray(node)) return node.forEach((n) => walk(n, visit));
  if (!node || typeof node !== 'object') return;
  if (typeof node.type === 'string') visit(node);
  for (const [k, v] of Object.entries(node))
    if (k !== 'metadata') walk(v, visit);
}
const isElement = (n) =>
  n.type === 'RegularElement' || n.type === 'SvelteElement';
const isComponent = (n) =>
  ['Component', 'SvelteComponent'].includes(n.type) ||
  (n.type === 'RegularElement' && n.name.includes('.'));

/// A stylesheet as Svelte reads it; the lines are those of the file.
const sheet = (css) => parse(`<style>${css}</style>`, { modern: true }).css;

/// The tokens of tokens.css: `names`, and `old` ones that only stand for another token.
export function readTokens(css) {
  const names = new Set();
  const old = new Set();
  for (const [, name, value] of css.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g))
    (/^var\(--[\w-]+\)$/.test(value.trim()) ? old : names).add(name);
  return { names, old };
}

/// The classes the primitives style everywhere, which is how they give themselves away on another element: the first
/// class of every :global() selector in src/design, and of every selector in base.css that is not a text utility.
const UTILITIES = new Set(
  'muted num row sm small spacer sr-only stack tnum xs'.split(' '),
);
export function primitiveClasses(components, baseCss) {
  const out = new Set();
  const first = (selector) => {
    const s = selector.children[0]?.selectors[0];
    if (s?.type === 'ClassSelector') return s.name;
    if (s && isGlobal(s) && s.args) return first(s.args.children[0]);
    return s?.type === 'TypeSelector' &&
      selector.children[0].selectors[1]?.type === 'ClassSelector'
      ? selector.children[0].selectors[1].name
      : undefined;
  };
  const rules = (nodes, onlyGlobal) => {
    for (const n of nodes)
      if (n.type === 'Rule') {
        for (const s of n.prelude.children) {
          if (onlyGlobal && !isGlobal(s.children[0].selectors[0])) continue;
          const name = first(s);
          if (name && !UTILITIES.has(name)) out.add(name);
        }
      } else if (n.block && !isKeyframes(n))
        rules(n.block.children, onlyGlobal);
  };
  rules(sheet(baseCss).children, false);
  for (const source of components) {
    const { css } = parse(source, { modern: true });
    if (css) rules(css.children, true);
  }
  return out;
}

/// All findings in one source: `{ rule, line, what }`.
/// `design`: the file is in src/design, so only the token rules apply. `css`: it is a stylesheet.
/// `tokens`: see `readTokens`; `local`: custom properties that components set for each other.
export function checkSource(
  source,
  {
    design = false,
    css = false,
    primitives = new Set(['card', 'btn', 'iconbtn']),
    tokens = null,
    local = new Set(),
  } = {},
) {
  const ast = css
    ? { css: sheet(source), fragment: null }
    : parse(source, { modern: true });
  const shift = css ? '<style>'.length : 0;
  const found = [];
  const add = (rule, node, what) => {
    if (design && rule in SCREEN_RULES) return;
    const line = source.slice(0, node.start - shift).split('\n').length;
    found.push({ rule, line, what: what.replace(/\s+/g, ' ') });
  };
  const own = new Set(customProperties(source));
  const names = (node, value) => {
    if (!tokens) return;
    for (const [, name, end] of value.matchAll(
      /var\(\s*(--[\w-]+)\s*([,)])/g,
    )) {
      const known = tokens.names.has(name);
      if (tokens.old.has(name)) add('token-name', node, `${name}: old name`);
      else if (known && end === ',')
        add('token-name', node, `${name}: a token needs no fallback`);
      else if (
        !known &&
        !own.has(name) &&
        !local.has(name) &&
        !name.startsWith('--bits-')
      )
        add('token-name', node, `${name}: no such token`);
    }
  };
  const declaration = (node, property, value) => {
    if (!LAYOUT.test(property)) add('look', node, `${property}: ${value}`);
    for (const rule of typedValues(property, value))
      add(rule, node, `${property}: ${value}`);
    names(node, value);
  };

  walk(ast.fragment, (node) => {
    if (isElement(node)) {
      const name =
        node.type === 'SvelteElement'
          ? strings(node.tag).find((t) => CONTROLS.has(t))
          : node.name;
      const role = strings(attribute(node, 'role')?.value);
      const stop = strings(attribute(node, 'tabindex')?.value);
      if (CONTROLS.has(name)) add('raw-control', node, `<${name}>`);
      else if (role.some((r) => CONTROL_ROLES.has(r)) || stop.includes('0'))
        add('raw-control', node, `<${node.name}> that takes the focus`);
      if (
        node.name === 'svg' &&
        ['width', 'height'].every((a) =>
          /^\d+$/.test(text(attribute(node, a)?.value)),
        )
      )
        add('drawn-mark', node, '<svg> of a fixed size');
      const paint = [];
      for (const a of node.attributes) {
        if (a.type === 'StyleDirective') {
          declaration(a, a.name, text(a.value));
        } else if (a.type !== 'Attribute') continue;
        else if (a.name === 'style')
          for (const part of text(a.value).split(';')) {
            const [, p, v] = part.match(/^\s*([\w-]+)\s*:\s*(.+?)\s*$/s) ?? [];
            if (p) declaration(a, p, v);
          }
        else if (PAINT.test(a.name)) {
          const values = strings(a.value);
          for (const v of values) {
            for (const rule of typedValues(a.name, v))
              add(rule, a, `${a.name}="${v}"`);
            names(a, v);
          }
          if (values.join() !== 'none') paint.push(a.name);
        }
      }
      if (paint.length) add('look', node, `<${node.name} ${paint.join(' ')}>`);
    } else if (isComponent(node)) {
      const size = attribute(node, 'size')?.value;
      for (const s of size === undefined || size === true ? [] : strings(size))
        if (/^\d+$/.test(s) && !ICON_SIZES.has(+s))
          add('typed-size', node, `<${node.name} size={${s}}>`);
    }
    if (node.attributes) {
      const hit = classTokens(node).find((c) => primitives.has(c));
      if (hit) add('raw-primitive', node, `<${node.name} class="${hit}">`);
    }
  });

  const styles = (nodes, inScope) => {
    for (const n of nodes) {
      if (n.type === 'Declaration') declaration(n, n.property, n.value);
      else if (isKeyframes(n)) {
        if (n.prelude.startsWith('-global-'))
          add('leaking-style', n, `@${n.name} ${n.prelude}`);
        add('look', n, `@${n.name} ${n.prelude}`);
      } else if (n.type === 'Atrule') {
        if (n.name === 'media')
          for (const [, px] of n.prelude.matchAll(/([\d.]+)px/g))
            if (!BREAKPOINTS.has(+px))
              add('typed-breakpoint', n, `@media ${n.prelude}`);
        if (n.block) styles(n.block.children, inScope);
      } else if (n.type === 'Rule') {
        // a stylesheet matches everywhere by nature: `css-import` stands for it
        const leaks =
          inScope || css ? [] : n.prelude.children.filter((s) => !isScoped(s));
        for (const s of leaks)
          add('leaking-style', s, source.slice(s.start, s.end));
        const selector = source.slice(
          n.prelude.start - shift,
          n.prelude.end - shift,
        );
        if (/:(hover|active)\b/.test(selector)) add('hover-style', n, selector);
        if (/\[data-large-text\b/.test(selector))
          add('text-switch', n, selector);
        styles(n.block.children, inScope || !leaks.length);
      }
    }
  };
  if (ast.css) styles(ast.css.children, false);

  for (const script of [ast.module, ast.instance])
    for (const n of script?.content.body ?? [])
      if (n.type === 'ImportDeclaration') {
        if (/\.css$/.test(n.source.value)) add('css-import', n, n.source.value);
        if (n.source.value === 'bits-ui') add('headless-import', n, 'bits-ui');
      }
  return found;
}

/// The custom properties a source sets, in its styles, in `style` attributes and with `style:--x`.
export function customProperties(source) {
  return [
    ...source.matchAll(/(?<![\w(-]|var\(\s*)(--[a-z][\w-]*)\s*[:=]/g),
  ].map((m) => m[1]);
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
