# Progress

Updated at the end of every milestone.

| #   | Milestone                  | Status                        |
| --- | -------------------------- | ----------------------------- |
| M0  | Foundation                 | ✅ Complete — awaiting review |
| M1  | Design system              | Next                          |
| M2  | Contracts and mock layer   | Not started                   |
| M3  | Shells and auth            | Not started                   |
| M4  | Learner core               | Not started                   |
| M5  | Assessment and completion  | Not started                   |
| M6  | Learner engagement         | Not started                   |
| M7  | Admin core                 | Not started                   |
| M8  | Admin people and reporting | Not started                   |
| M9  | Marketing site             | Not started                   |
| M10 | Polish and QA              | Not started                   |

---

## M0 — Foundation ✅

### Exit criteria

| Criterion                                      | Result                                                       |
| ---------------------------------------------- | ------------------------------------------------------------ |
| `pnpm dev` runs web on 3000 and webapp on 3001 | ✅ both serve HTTP 200                                       |
| `/dev/kitchen-sink` renders tokens             | ✅ 12 sections, 36 swatches, values read live from the CSSOM |
| `pnpm lint`                                    | ✅ 5/5 packages                                              |
| `pnpm typecheck`                               | ✅ 5/5 packages                                              |
| `pnpm test`                                    | ✅ 23 tests                                                  |
| `pnpm build`                                   | ✅ both apps, 5 static routes                                |

### What exists

**Monorepo** — pnpm 11 workspaces + Turborepo 2.11, Node 24.18.0 pinned in `.nvmrc`
and `engines`. Every third-party version lives in the `catalog:` block of
`pnpm-workspace.yaml`.

**`packages/config`** — shared TypeScript, ESLint and Prettier presets.
TypeScript runs `strict` + `noUncheckedIndexedAccess` + `noUnusedLocals` +
`verbatimModuleSyntax`. ESLint runs type-aware rules and enforces two of the
non-negotiables directly: `lucide-react` imports are banned, and bare hex colour
literals in `.tsx` files are an error.

**`packages/ui`** — the CoreLearn theme (`src/styles/theme.css`), `cn()`, and the
Button. Tokens cover surfaces, lines, brand, reward, status and charts, plus the radius
hierarchy (6/10/16px), two tinted elevations, and the reading measure (18px / 1.65 /
70ch). Tailwind's default shadow scale and the type steps above 60px are cleared.
Reduced motion is handled at the base layer for both `prefers-reduced-motion` and the
in-app `data-reduce-motion` attribute; `:focus-visible` always draws a ring.

**`packages/contracts`** — zod primitives (branded `Id`, slug, email, ISO datetime,
`paginated()`, `ApiError`) and every enum from the domain model. All types are inferred;
none are hand-written.

**`packages/api-client`** — the 16 resource names and the query-key root.

**`apps/webapp`** (3001) — root layout with `next/font`, a placeholder home, and the two
dev pages.

**`apps/web`** (3000) — placeholder landing that proves the shared package renders
identically in the second app.

### Routes to review

| Route                                  | What it shows                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------------ |
| http://localhost:3001/dev/kitchen-sink | Every token, the type scale, radius, depth, Button, Phosphor weights, package wiring |
| http://localhost:3001/dev/type         | Bricolage Grotesque + Figtree specimen, tabular numerals                             |
| http://localhost:3001/                 | Placeholder home                                                                     |
| http://localhost:3000/                 | Placeholder landing                                                                  |

### Verified, not assumed

Checked in the running app rather than inferred from the config:

- Tokens resolve to the brief's values (`--primary` = `#7bc043`, `--background` = `#f8f9f5`).
- Utilities defined in the workspace package generate in both apps
  (`rounded-control` 6px, `rounded-card` 10px, `rounded-hero` 16px,
  `text-reading` 18px/29.7px, `max-w-reading` 70ch, `shadow-raised` foreground-tinted).
- Cleared steps really are gone: `shadow-lg` → `none`, `text-7xl` → no rule,
  while `text-6xl` is still 60px.
- Fonts apply: Bricolage Grotesque on headings, Figtree on body.
- No horizontal overflow at 375px or 1280px in either app.
- `:focus-visible`, `prefers-reduced-motion` and `[data-reduce-motion]` rules are all
  present in the served CSS.

### Known gaps

Deliberately left for later milestones:

- **No OKLCH 50–950 primary scale and no contrast test** — M1. M0 ships the named
  tokens from the brief at their stated hex values.
- **No alternative font pairing** on `/dev/type` — M1, for the approval decision.
- **Only one component** (Button). The rest of the custom component set is M1.
- **No component test infrastructure** (Testing Library + jsdom) — M1. Vitest currently
  runs in `packages/contracts` only.
- **No Playwright / axe** — M10.
- **`MockApiClient`, the `ApiClient` interface, hooks and the dev toolbar** — M2.
  `packages/api-client` currently exports only resource names and the query-key root.
- **Entity schemas** beyond primitives and enums — M2.
- **`output: "standalone"`** is not set on either app yet — phase 3, with the
  Dockerfiles. `outputFileTracingRoot` is already pointed at the monorepo root.
- **Dark theme** — tokens are structured for it, but phase 1 ships light only.

### Decisions needing a call at M1 review

1. **Font pairing** — approve Bricolage Grotesque + Figtree, or compare the alternative.
2. **Phosphor icon weight** — one standard weight; the kitchen sink shows regular, bold,
   fill and duotone side by side. Current default in components is `bold`.
3. **Input border contrast** — `--input` `#d6dccc` is 1.33:1 against the background.
   WCAG 2.2 SC 1.4.11 wants 3:1 for a form field boundary, which needs roughly
   `#8d9187` — a visibly heavier border than the rest of the surface treatment.
   Either darken it, or keep the light border and identify fields by a filled
   background plus the focus ring. Live at M1, when Input lands.
