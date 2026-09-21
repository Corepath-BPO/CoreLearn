# Decisions

One entry per non-trivial decision: context, decision, consequence. Newest last.

---

## 001 — TypeScript pinned to 6.0.3, not 7.x

**Context.** TypeScript 7.0 (the Go-native compiler) is the current release on npm and
is 8–12x faster. But `typescript-eslint@8.70` declares `typescript: ">=4.8.4 <6.1.0"`,
because TS 7 ships without the stable JavaScript Compiler API that type-aware linting
depends on. That API is expected in 7.1.

**Decision.** Pin `typescript@6.0.3` in the catalog. Revisit when typescript-eslint
ships TS 7 support.

**Consequence.** Slower typechecks than TS 7 would give, but type-aware lint rules keep
working. `baseUrl` is already deprecated in TS 6 and removed in 7, so all tsconfigs use
`paths` alone (resolved relative to the config file) and are ready for the upgrade.

---

## 002 — ESLint pinned to 9.39.5, not 10.x

**Context.** ESLint 10 works with `typescript-eslint` but crashes with the React
tooling. Two separate failures were reproduced:

- `eslint-config-next@16.3.5` → `TypeError: scopeManager.addGlobals is not a function`
- `eslint-plugin-react@7.37.5` → `TypeError: contextOrFilename.getFilename is not a function`

**Decision.** Pin `eslint@9.39.5` and `@eslint/js@9.39.5`.

**Consequence.** ESLint 10 offers nothing this project needs today, and the foundation
stays boring. Revisit once the React plugins publish ESLint 10 support.

---

## 003 — `eslint-config-next` replaced by composing plugins directly

**Context.** `eslint-config-next` bundles a vendored parser plus `eslint-plugin-react`,
`eslint-plugin-react-hooks` and `eslint-plugin-jsx-a11y` at versions we do not control.
It was also the source of one of the ESLint 10 crashes above.

**Decision.** `packages/config/eslint/react.mjs` composes `eslint-plugin-react`,
`eslint-plugin-react-hooks` and `eslint-plugin-jsx-a11y` directly;
`next.mjs` adds `@next/eslint-plugin-next`'s flat `core-web-vitals` config on top.

**Consequence.** Same Core Web Vitals rules, but the accessibility ruleset is pinned by
us — which matters because WCAG 2.2 AA is a non-negotiable. `settings.react.version` is
pinned to `"19.3"` rather than `"detect"`: detection probes the filesystem on every run
and is the exact code path that breaks across ESLint majors.

---

## 004 — pnpm catalog as the single version source

**Context.** Six workspace packages will grow to eight. Version drift between them is a
slow, annoying class of bug.

**Decision.** Every third-party version lives in the `catalog:` block of
`pnpm-workspace.yaml`; packages reference `"catalog:"`.

**Consequence.** One place to bump a version. Packages added by the `shadcn` CLI write
explicit versions instead — move them into the catalog when that happens.

---

## 005 — Tailwind entry point lives in the app, tokens live in the package

**Context.** Tailwind v4 resolves `@source` paths relative to the file that declares
them, and does not scan `node_modules` — where pnpm symlinks workspace packages.
Putting `@import "tailwindcss"` inside `packages/ui` would make the scan root a
node_modules path.

**Decision.** Each app's `globals.css` owns `@import "tailwindcss"`, then imports
`@corelearn/ui/styles/theme.css` (tokens only, no Tailwind import) and declares
`@source "../../../../packages/ui/src"`.

**Consequence.** Verified in the running app: utilities defined by the package
(`rounded-card`, `shadow-raised`, `text-reading`, `bg-reward`) all generate correctly in
both apps. Any future workspace package that ships classes needs its own `@source` line.

---

## 006 — Tailwind's default shadow scale and the top of the type scale are cleared

**Context.** The brief allows two shadow levels and a type scale that stops at 60px.
Leaving Tailwind's defaults in place makes it easy to drift off-system by accident.

**Decision.** `--shadow-*` (2xs…2xl) and `--text-7xl/8xl/9xl` are set to `initial` in
`@theme`. Only `shadow-raised`, `shadow-overlay` and `text-xs`…`text-6xl` exist.

**Consequence.** Verified: `shadow-lg` resolves to `none` and `text-7xl` produces no
rule, while `text-6xl` is still 60px. Note this makes an off-scale class _inert_, not a
build error — the mistake shows up visually rather than failing CI. Stock shadcn
components use `rounded-md` and `shadow-xs`, so each added component needs its classes
mapped onto the CoreLearn scale; `radius` defaults are kept so those do not break
outright.

---

## 007 — Button default height is 44px

**Context.** shadcn's default button is 36px tall. The brief requires 44px touch targets
for primary controls, and a denser size for admin tables.

**Decision.** `size="default"` is `h-11` (44px), `size="sm"` is `h-9` (36px) for dense
admin UI, `lg` is `h-12`. Radius is `rounded-control` (6px). The `link` variant uses
`--primary-strong`, because `--primary` as text on a light background fails AA.

**Consequence.** A deliberate divergence from stock shadcn. Any shadcn component added
later that embeds a button size needs the same treatment.

---

## 008 — `@typescript-eslint/consistent-type-definitions` is off

**Context.** The rule requires `interface` over `type` for object types. The codebase is
zod-first: most types are `z.infer<typeof Schema>` aliases.

**Decision.** Turn the rule off and use `type` throughout.

**Consequence.** One consistent syntax instead of a split between inferred aliases and
hand-written interfaces.

---

## 009 — One icon family, enforced by tooling

**Context.** The brief allows one icon family (Phosphor), but `shadcn add` always emits
`lucide-react` imports.

**Decision.** Three layers:

1. Icons are imported from `@phosphor-icons/react/dist/ssr`, which is server-component
   safe (the package root is `"use client"`).
2. `pnpm ui:add <component>` runs the shadcn CLI and then rewrites lucide imports to
   Phosphor, aliasing back to the original local name so the JSX never changes. An
   unmapped icon is a hard failure, not a silent pass.
3. ESLint bans importing `lucide-react` anywhere.

**Consequence.** `components.json` still says `"iconLibrary": "lucide"` because that is
what the CLI emits; the codemod is what makes it true. The icon _weight_ is still open —
the kitchen sink renders regular/bold/fill/duotone for the M1 review.

---

## 010 — `unrs-resolver` build script is not run on install

**Context.** pnpm 11 turns an un-approved dependency build script into a hard error that
blocks every script in the repo. `unrs-resolver` (pulled in by the Next lint plugin's
import resolver) has a postinstall.

**Decision.** Listed under `ignoredBuiltDependencies`. Its prebuilt native binding
(`@unrs/resolver-binding-*`) installs as an optional dependency and is what actually
loads; the postinstall is only a source-build fallback.

**Consequence.** `pnpm install` is non-interactive on a fresh clone and in CI.

---

## 011 — Vitest added in M0 so the milestone gate is real

**Context.** M0's exit criteria include `pnpm test` passing. With no test setup,
`turbo run test` finds no tasks and passes vacuously — a false green.

**Decision.** Wire Vitest into `packages/contracts` with real tests (23 of them: every
enum accepts its own options and has no duplicates, slug validation, pagination shape,
error shape).

**Consequence.** Component testing infrastructure (Testing Library + jsdom) is still
outstanding and lands in M1 with the component set.

---

## 012 — Forward note: Proxy is not the auth boundary (phase 2)

**Context.** Section 6 of the brief says the webapp protects routes in the Next.js
request-interception file. In Next 16 that file is `proxy.ts` (renamed from
`middleware.ts`, Node runtime only, edge not supported). The Next docs now explicitly
warn that a matcher change or moving a Server Function can silently remove Proxy
coverage, and that authorization must be checked inside each Server Function.

**Decision.** Not actionable until phase 2, recorded now: `proxy.ts` does a cheap
optimistic cookie check and redirect for UX only. Real enforcement is CASL in NestJS,
plus a check in every Server Function.

**Consequence.** No change to phase 1. Flagged so the phase 2 auth work does not treat
Proxy as a security boundary.

---

## 013 — Two palette values corrected to actually meet AA

**Context.** Every token pair in section 8.2 of the brief was measured during M0
verification. Three did not meet WCAG 2.2 AA:

| Pair                                                    | Measured | Required                         |
| ------------------------------------------------------- | -------- | -------------------------------- |
| `--ring` `#7bc043` on `--background`                    | 2.10:1   | 3:1 (SC 1.4.11, focus indicator) |
| `--destructive-foreground` on `--destructive` `#d2443a` | 4.44:1   | 4.5:1 (normal text)              |
| `--input` `#d6dccc` on `--background`                   | 1.33:1   | 3:1 (SC 1.4.11, field boundary)  |

**Decision.** Fixed the first two, since both were cheap and both missed the brief's own
stated intent rather than expressing a design preference:

- `--ring` is now `#4a7a25` (the existing `--primary-strong`). 4.84:1 on background,
  5.01:1 on card, 4.58:1 on muted. Still unmistakably green.
- `--destructive` is now `#d04339`, a 1% darkening that reaches 4.53:1. The brief said
  "about 4.6:1"; the hex it specified did not deliver that.

The third is **not** changed. Reaching 3:1 needs roughly `#8d9187`, a visibly heavier
border than the calm surface treatment the brief asks for, and that is a design call
rather than a defect fix. No Input component exists yet, so it is live at M1.

**Consequence.** The focus ring is dark green rather than brand green. The M1 contrast
test will assert all of these automatically so the palette cannot regress.
