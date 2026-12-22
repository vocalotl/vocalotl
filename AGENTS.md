# Vocalotl

Run `npm --prefix app run check`, `npm run lint` and `npm run format:check` (Sudsy, config in `sudsy.yaml`; `npm ci` once at the root) from the root. Start with `docs/plan.md` and consult `docs/research/` for evaluation protocols. Preserve consent and storage limits. Keep restricted datasets, recordings and credentials outside the checkout. For rehearsal use synthetic inputs only. Recover an existing job by source, inputs and artifacts before dispatch.

Work in a fresh clone. Never force-push main.

- `npm --prefix app run e2e` builds this checkout and serves it on a free port; it never reuses a running server and stops if the served files differ from `app/dist` (`app/README.md`).
- No audio or large data in git; document how to fetch it. Exception: small synthetic test fixtures made from public-domain or CC0 voices, with their generator committed (for example `app/tests/fixtures/fixture.wav`, about 1.4 MB).

## Honest evaluation

- Never score a change on data used to fit or select it.
- Tune on development splits only.
- Write the expected results (pre-register them) and commit them before scoring a locked test set.
- Score each locked test set once per change, and report the result as it comes out.

## Long compute

- Jobs over about 10 minutes run on GitHub Actions, not on the 4-core dev box.

## UI design process (owner, 2026-12-12)

No UI implementation without owner-approved mockups. Every visual change goes through these phases:

1. **Design** (no app code): a design system plus high-fidelity static mockups in `docs/design/`. They follow https://github.com/anthropics/knowledge-work-plugins/tree/main/design, and the agent runs its design-critique and accessibility-review checklists on its own output before showing it.
2. **Owner review:** the owner's feedback is quoted verbatim, then a revision round, then the critique and accessibility checks again.
3. **Build:** only after approval, one screen at a time against the approved mockups.

Why: the first redesign was built from a written spec without approved mockups, and the owner found the result "still ugly and not well-designed".

## No AI art (owner, 2026-12-13)

No AI-drawn or generated illustrations, mascots or images anywhere: not in the app, the mockups or the docs. Visuals come from the data, typography, the Lucide icon set and the colour system, unless the owner supplies the art.

## No real users yet (owner, 2026-12-15)

"I already told you we don't have real users yet so stop worrying about backwards compatibility." Until launch: no migrations, upgrade paths, old-data handling or compatibility states. Change formats and methods directly.

## Lint and format (Sudsy)

`npm run lint` must report 0 errors and 0 warnings; fix findings, or turn a wrong rule off in `sudsy.yaml` with a one-line reason. Do not add inline suppressions. CI fails on unformatted files: run `npm run format` before you commit, but never on files other agents are editing. Files whose sha256 or git object id is pinned in a `*frozen*.json`, registered results, pre-registrations, approved mockups and data are excluded in `sudsy.yaml`; keep them out. `exclude` also stops linting, so name an excluded source file in `lint-frozen.txt`, which `npm run lint` adds back.
