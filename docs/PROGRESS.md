# Progress

Updated at the end of every milestone.

| #   | Milestone                  | Status                        |
| --- | -------------------------- | ----------------------------- |
| M0  | Foundation                 | ✅ Complete                   |
| M1  | Design system              | ✅ Complete — awaiting review |
| M2  | Contracts and mock layer   | Next                          |
| M3  | Shells and auth            | Not started                   |
| M4  | Learner core               | Not started                   |
| M5  | Assessment and completion  | Not started                   |
| M6  | Learner engagement         | Not started                   |
| M7  | Admin core                 | Not started                   |
| M8  | Admin people and reporting | Not started                   |
| M9  | Marketing site             | Not started                   |
| M10 | Polish and QA              | Not started                   |

---

## M1 — Design system ✅

### Exit criteria

| Criterion                                    | Result                                                       |
| -------------------------------------------- | ------------------------------------------------------------ |
| Complete tokens                              | ✅ named tokens + OKLCH 50–950 primary scale + motion easing |
| OKLCH scale                                  | ✅ anchored on both brand greens, both round-trip exactly    |
| Contrast test                                | ✅ 32 assertions, parses `theme.css` itself, fails below AA  |
| Type specimen with one alternative           | ✅ `/dev/type` shows both pairings on the same content       |
| Custom components (§10.5) in all states      | ✅ 27 components on the kitchen sink                         |
| `pnpm lint` / `typecheck` / `test` / `build` | ✅ all green, 96 tests                                       |

### What exists

**Palette.** The 50–950 primary scale is generated in OKLCH with hue interpolated
between the two brand hues. Lightness decreases monotonically, chroma peaks at 500, and
500/700 round-trip to `#7bc043` and `#4a7a25` exactly. Measured on `--background`:
**700 and darker carry body text**, **600 is large-text and non-text only**, lighter
steps are fills.

**The contrast test is the real deliverable here.** It reads `theme.css` rather than a
copy, checks 20 foreground/background pairs plus the focus ring against all three
surfaces it can land on, and asserts the scale's shape. It would have caught all three
of the AA failures found at the end of M0.

**27 components**, on 23 shadcn primitives:

| Group           | Components                                                                              |
| --------------- | --------------------------------------------------------------------------------------- |
| Progress        | ProgressRing, ProgressBar, GoalRing, LevelProgress                                      |
| Time and status | TimeLeft, DueBadge, UnitStatusIcon, AutosaveIndicator                                   |
| Rewards         | PointsPill, StreakChip, WeeklyStreak, BadgeMedal, Celebration                           |
| Content         | CourseCard (hero/grid/row), ActionCard, EmptyState, PageHeader, AvatarGroup             |
| Controls        | SegmentedControl, InlineEditableText, FileDropzone, KbdHint, ShortcutSheet, CommandMenu |
| Heavy           | DataTable, SortableList, RichTextEditor                                                 |
| Illustration    | Seven spot illustrations, one family                                                    |

**`pnpm ui:add` now does three things**: runs the shadcn CLI, rewrites lucide imports to
Phosphor (failing loudly on an unmapped icon), and normalises radius and shadow classes
onto the CoreLearn scale. The manual tuning step Decision 006 predicted is retired.

### Routes to review

| Route                                  | What it shows                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------------ |
| http://localhost:3001/dev/kitchen-sink | Tokens, OKLCH scale, type, radius, depth, and all 27 components in every state |
| http://localhost:3001/dev/type         | Both font pairings on the same content, with the case against each             |

### Verified, not assumed

- All 11 scale utilities generate; lightness runs 97.2 → 19.6 in Lab, monotonically.
- 33 section headings, 20 progress bars, 3 radiogroups, 151 icons render on the kitchen
  sink; Tiptap loads through its lazy boundary.
- No horizontal overflow at 375px or 1280px.
- 96 tests: 23 contract, 32 theme/contrast, 41 formatting and component behaviour.

### Known gaps

- **DataTable, SortableList and RichTextEditor have thin APIs on purpose.** They were
  built against no real data; their surfaces will firm up at first real use in M7/M8.
- **No Playwright or axe** — M10. Component tests cover roles, names and keyboard
  behaviour, but nothing has been run through a real accessibility engine yet.
- **The alternative font pairing loads on every page** while the comparison is open. It
  is removed once the pairing is chosen.
- **`--input` contrast is still unresolved** — see the decision below.
- **No dark theme.** Tokens are structured for it; phase 1 ships light only.
- **MockApiClient, hooks and the dev toolbar** — M2. Everything on the kitchen sink is
  hand-written sample data.

### Decisions needed to close M1

1. **Font pairing** — Bricolage Grotesque + Figtree (current), or Instrument Serif +
   Inter. `/dev/type` shows both, with the case against each.
2. **Icon weight** — regular, bold, fill or duotone. Currently `bold`, set in one
   constant (`ICON_WEIGHT`), so changing it is a one-line edit.
3. **Input border contrast** — `--input` `#d6dccc` is 1.33:1 against the background.
   SC 1.4.11 wants 3:1 for a form field boundary, which needs roughly `#8d9187` — a
   visibly heavier border than the rest of the surface treatment. Either darken it, or
   keep the light border and identify fields by a filled background plus the focus ring.
   Input now exists, so this is live.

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
