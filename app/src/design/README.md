# Design system in code

The look is decided in [`docs/design/design-system.md`](../../../docs/design/design-system.md); which component draws what, and the rules for screens, in [`docs/design/components.md`](../../../docs/design/components.md).

- `tokens.css`: every colour, type step, space, corner, shadow and duration, light and dark. `contrast.test.ts` checks the colour pairs (WCAG AA).
- `base.css`: elements, cards, notices, dialogs, and reduced motion (nothing moves; fades take at most 120 ms).
- `*.svelte`: the primitives. Behaviour comes from Bits UI where a control needs it; no other folder imports it. Tests in `primitives.test.ts`, all states in the gallery (`npm run dev`, then `#/gallery`).
- To place a primitive, style it from an element of your own: `.own > :global(.x)`. A new look is a variant here, not a style there.
- `npm run check` finds what a screen draws by hand (`scripts/check-components.mjs`).
- Icons are Lucide, imported one by one. No drawn or generated pictures (owner rule).
- Colour is never the only sign: groups have shapes, states have an icon and a word.

## Charts

- Female is a circle in rose, male a triangle in cobalt, you a diamond. The two group colours are used for nothing else.
- The pairs pass the dataviz validator, all pairs: light `#d6336c,#2563eb` on `#ffffff` (colour-blind worst 20.4, normal 32.7), dark `#e8508a,#4c8df6` (17.0, 28.1), contrast at least 3 : 1.
- Your 95 % ellipse on the map is the two 95 % ranges scaled by sqrt(chi2_2(0.95)) / 1.96, with the errors taken as independent.
- Keys on the map: + and - zoom, 0 resets, arrows pan, Shift with left or right steps through the voices, Home goes to you, Enter plays, Escape clears.
