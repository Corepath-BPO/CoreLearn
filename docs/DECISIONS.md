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

---

## 014 — The OKLCH primary scale is generated, then asserted

**Context.** The brief asks for a 50–950 scale in OKLCH anchored on `#7BC043` (500)
and `#4A7A25` (~700). Hand-picking eleven steps produces uneven jumps; a naive
interpolation produced a scale whose chroma dipped at 600 and rose again at 700.

**Decision.** Lightness and chroma are set from explicit per-step anchors, with hue
interpolated between the two brand hues (133.67° → 134.20°). 500 and 700 are pinned to
the measured OKLCH of the brand greens, so both round-trip to their exact hex. The
generator was a one-off; the committed artefact is the CSS, and `theme.test.ts` asserts
the properties that matter — both anchors round-trip, lightness strictly decreases, and
chroma peaks at 500 and tapers to both ends.

**Consequence.** No build step and no drift. Measured against `--background`: 700 and
darker carry body text (4.84:1), 600 is large-text and non-text only (3.14:1), and
everything lighter is fills only. That is documented on the kitchen sink.

---

## 015 — The contrast test parses theme.css rather than a copy of it

**Context.** A palette test that hardcodes the values it checks cannot fail for the one
reason you wrote it: someone changing a token.

**Decision.** `theme.test.ts` reads `theme.css`, parses the `:root` block, and asserts
20 foreground/background pairs plus the focus ring against all three surfaces it can
land on. It also checks that every `--color-*` in `@theme inline` points at a token that
exists, that the type scale is still capped, and that both reduced-motion paths survive.

**Consequence.** It immediately earned its keep twice. It caught that a CSS comment
ending in `--background:` made the declaration regex swallow the next real declaration
(comments are now stripped before parsing), and it caught an assertion of mine that was
simply wrong: chart fills do not owe 3:1 under SC 1.4.11 when the chart carries a legend,
and demanding it would have meant dropping the brand green as series 1. That assertion
was replaced with what actually matters — no series invisible, and every pair separated
by at least 0.1 in OKLab.

---

## 016 — `ui:add` normalises shadcn output onto the CoreLearn scale

**Context.** Decision 006 predicted that each added shadcn component would need its
radius and shadow classes mapped by hand. Twenty-three components in, that was already
a chore — and because the stock shadow scale is cleared from the theme, a missed
`shadow-sm` renders _nothing_, which is easy to miss in review.

**Decision.** `scripts/ui-add.mjs` now rewrites radius and shadow classes as well as
icons: `shadow-xs|sm` → `shadow-raised`, `shadow-md|lg|xl` → `shadow-overlay`,
`rounded-sm` → `rounded-control`, `rounded-lg` → `rounded-card`, `rounded-xl` →
`rounded-hero`, and `rounded-md` → `rounded-card` on overlay surfaces or
`rounded-control` elsewhere. Directional variants (`rounded-t-lg`) are preserved.

**Consequence.** A freshly added component lands on-system. Two related fixes went in
at the same time: the icon rewrite is now atomic per file (a partial mapping used to
leave a file importing names Phosphor does not export), and `--fix-only` re-runs the
rewrite after extending `ICON_MAP` without touching the CLI. Decision 006's manual step
is retired.

---

## 017 — DataTable re-exports its column type

**Context.** TanStack Table v9 threads the feature set through `ColumnDef`'s first type
parameter. `DataTable` owns that set, so an app writing columns could not name the type
without installing `@tanstack/react-table` itself — and the first attempt at the kitchen
sink reached for `any` to get around it.

**Decision.** `packages/ui` exports `DataTableColumn<TData>`.

**Consequence.** Apps get fully typed `row.original` with no direct TanStack dependency,
and the `any` is gone. Other v9 notes for M8: `useReactTable` → `useTable`, row models
move into `tableFeatures()`, `table.getState()` → `table.state`, `flexRender` still
works as a function.

---

## 018 — date-fns `isToday`/`isThisWeek` ignore an injected clock

**Context.** `describeDueDate(due, now)` documents `now` as injectable. It was not:
`isToday`, `isTomorrow` and `isThisWeek` compare against the system clock and silently
ignored the argument. In production the default made it look correct; any caller passing
an explicit "as of" date would have got wrong labels.

**Decision.** Those calls are replaced with `differenceInCalendarDays` against `now`,
and `isSameWeek(due, now, { weekStartsOn: 1 })`.

**Consequence.** `now` is genuinely injectable, the kitchen sink renders identically on
every review, and reports can label dates relative to a chosen date later. Found by the
tests, which is the argument for writing them.

---

## 019 — Testing Library cleanup is wired up explicitly

**Context.** Vitest runs with `globals: false`. Testing Library's automatic unmount
hooks into a global `afterEach`, so it never registered — three tests failed by matching
leftover DOM from the previous test rather than anything real.

**Decision.** `vitest.setup.ts` calls `afterEach(cleanup)` explicitly.

**Consequence.** Tests are isolated. Keeping `globals: false` means test helpers stay
imported rather than ambient, which is worth the one line.

---

## 020 — The icon weight lives in one constant

**Context.** The brief allows one icon weight, and the choice is still open pending the
M1 review.

**Decision.** `ICON_WEIGHT` in `packages/ui/src/lib/icon.ts`, currently `"bold"`, with
`ICON_WEIGHT_ACTIVE` (`"fill"`) reserved for done/earned states. `PhosphorIcon` is
derived as `typeof Check` rather than deep-imported from Phosphor's internal type
module, so it survives the package moving its types.

**Consequence.** The M1 decision is a one-line change. The kitchen sink renders all four
candidate weights side by side.

---

## 021 — Tiptap is loaded on demand

**Context.** ProseMirror is large and only the course builder needs it.

**Decision.** `RichTextEditor` is a thin wrapper around `React.lazy(() =>
import("./rich-text-editor-impl"))`, with a fallback shaped like the editor rather than
a spinner.

**Consequence.** A learner reading a lesson never downloads the editor, and the layout
does not jump when it arrives. `immediatelyRender: false` is set, which Tiptap 3
requires under SSR.

---

## 022 — packages/ui depends on packages/contracts

**Context.** `UnitStatusIcon` maps every unit type to an icon. Declaring that map as
`Record<UnitType, PhosphorIcon>` makes adding a unit type to the domain a compile error
until it has an icon — but only if the UI package can see `UnitType`.

**Decision.** `@corelearn/ui` depends on `@corelearn/contracts`.

**Consequence.** The design system is coupled to the domain, which is the right trade
for a product design system rather than a general-purpose one: the exhaustiveness check
is worth more than portability CoreLearn will never use.

---

## 023 — M1 review decisions closed

**Context.** The three questions M1 ended on.

**Decisions.**

1. **Font pairing: Bricolage Grotesque + Figtree**, as proposed. `/dev/type` keeps the
   comparison as a record, but the alternative pairing now loads from a nested layout on
   that route only, so no other page pays for two extra families.
2. **Icon weight: `bold`**, with `fill` reserved for done and earned states. Fourteen
   components were hardcoding the strings, which made the "one-line change" claim in
   decision 020 untrue; they now all read `ICON_WEIGHT` / `ICON_WEIGHT_ACTIVE`.
3. **`--input` darkened from `#d6dccc` to `#8a9182`** — 3.08:1 on `--background`,
   3.19:1 on `--card`. A field's border is the only thing identifying it as a control,
   so SC 1.4.11 applies and the brief's value measured 1.33:1. This is the lightest
   value in the palette's green-grey family that clears the bar, and the contrast test
   now asserts it against both surfaces so it cannot drift back.

**Consequence.** Inputs read as noticeably more defined than the rest of the surface
treatment. That is the cost of the rule; if it turns out to be too heavy in the real
forms that arrive in M3, the alternative is a filled field background carrying the
boundary instead — but that is a bigger change than a token swap.

---

## 024 — The mock parses every response through its contract

**Context.** A mock that hands back plain fixtures drifts from the contracts the
moment either changes, and the drift only shows up as a runtime bug in a screen.

**Decision.** `MockApiClient` runs every response through its schema on the way out
and throws `MOCK_CONTRACT_VIOLATION` if it does not match. The seed does the same on
construction, and `seed.test.ts` re-parses every collection as belt and braces.

**Consequence.** "The mock data cannot drift from the contracts" is enforced rather
than asserted. The cost is that a schema change surfaces as a loud mock failure — which
is the point.

---

## 025 — Mock mutations are real, and persist for the tab

**Context.** A mock where completing a lesson does nothing makes flows impossible to
review: you cannot check that finishing a course produces a certificate if finishing it
changes nothing.

**Decision.** Mutations mutate the in-memory store and mirror it to `sessionStorage`.
Every derived number — progress percent, minutes remaining, units remaining, status,
resume point — is recomputed in one place (`#recalculate`) from per-unit progress, so
they cannot contradict each other. sessionStorage rather than localStorage: closing the
tab gives the pristine seed back.

**Consequence.** Completing units, passing quizzes, self-enrolling and grading all work
end to end today. Quiz grading is genuinely implemented per question type, including the
ordering and matching cases.

---

## 026 — Seed dates are relative to today, not a pinned date

**Context.** The first seed pinned everything to 2026-03-11 so screenshots would be
identical. Opening the app six months later showed "Overdue by 193 days" on every row.

**Decision.** The dataset is built relative to the current date, anchored to 09:00 so
the time of day does not shift "due today". The faker seed stays fixed, so the same
forty people and the same courses appear every time.

**Consequence.** Due states are always meaningful. Determinism that matters — who and
what exists — is kept; determinism that did not — absolute dates — is dropped. A
regression test asserts that due dates straddle today and stay within a sensible range.

---

## 027 — A forced failure is not retried

**Context.** The dev toolbar's "Fail next request" did nothing visible. The query client
retries 5xx errors twice, and the flag clears after one use, so the retry succeeded and
the error state never appeared.

**Decision.** The injected error carries code `FORCED_FAILURE`, and the retry predicate
refuses to retry it.

**Consequence.** The switch does what it says. Found by clicking it rather than by
reading the code, which is the argument for checking the running app.

---

## 028 — Toolbar settings persist for the session

**Context.** Persona and latency lived in React state, so a reload reset them. Since
skeletons only render on a fresh mount (TanStack keeps previous data through a
refetch), "slow" could never actually be observed — the one thing it exists for.

**Decision.** Persona, latency and empty mode persist to `sessionStorage`.
`failNextRequest` deliberately does not: a one-shot failure surviving a reload would be
a trap.

**Consequence.** Set slow, reload, and watch the skeletons on first paint — verified
across all eight probe panels.

---

## 029 — Quizzes never send the answer key to the browser

**Context.** `Quiz` carries `correctOptionId`, `acceptedAnswers` and explanations.

**Decision.** `QuizForLearnerSchema` is a separate contract with those fields omitted
per question type, and `quizzes.forLearner` strips them. Grading happens behind the
client; explanations come back with the results, not with the questions.

**Consequence.** The phase 2 API has an explicit contract to implement rather than a
convention to remember. `FREE_TEXT` is never auto-marked correct — it is graded by a
person, and the mock reflects that.

---

## 030 — The shadcn `form` component is hand-written

**Context.** `pnpm ui:add form` pulls in `button` as a dependency, and the CLI prompts to
overwrite the existing file. The CoreLearn Button is heavily customised (44px default,
`rounded-control`, the `reward` variant, `--primary-strong` links), so overwriting it
would undo decision 007.

**Decision.** `packages/ui/src/components/form.tsx` is written by hand.

**Consequence.** Two improvements on the registry version came for free:
`FormMessage` is a live region, so a validation error is announced rather than only
appearing, and the error id joins the description in `aria-describedby` so a screen
reader reads both. The general rule: a registry component whose dependencies are already
customised gets written by hand. `ui:add` still handles everything else.

---

## 031 — Navigation hrefs are typed against the route manifest

**Context.** `typedRoutes` is on, and a nav definition holding `href: string` defeats it.

**Decision.** `NavItem.href` is Next's `Route` type, so a link to a route that does not
exist is a build error. Hrefs that arrive at runtime — a notification's `href` — go
through `toInternalHref`, the one place a cast is allowed, and it refuses anything that
is not an app-relative path first.

**Consequence.** Dead nav links cannot ship. The runtime guard also closes an
open-redirect shape: a notification href of `https://elsewhere.example` becomes the
fallback rather than an off-site link.

---

## 032 — Navigation is filtered by permissions, not by role

**Context.** It is tempting to branch on `role === "ADMIN"`. That makes the UI a second,
drifting copy of the authorization rules.

**Decision.** Every nav item optionally declares `requires: Permission`, and the shells
filter against the permission list `/auth/me` returns. The command palette filters the
same way, so it can never offer a shortcut to something the sidebar hides.

**Consequence.** Verified: an admin sees 11 sidebar items across 5 groups; an instructor
sees 4 across 3; a learner has no route into the admin area at all. The UI remains a
mirror of the permissions and is still not the security boundary — the API enforces.

---

## 033 — Phase 1 has no route guard, on purpose

**Context.** The brief has the webapp protecting routes in `proxy.ts`. That needs an
httpOnly session cookie, which needs the real API.

**Decision.** The auth screens are fully built and work against the mock — signing in
sets the persona and redirects — but there is no route guard. The admin area is gated on
the permission list, which is a real check against real data. A `ShellError` handles the
`UNAUTHENTICATED` case, so the path exists before there is anything to trigger it.

**Consequence.** No fake auth gate pretending to be security. Phase 2 adds `proxy.ts`
for the optimistic redirect only, with enforcement in CASL and in each Server Function,
per decision 012.

---

## 034 — Unbuilt destinations say which milestone builds them

**Context.** Navigation needs somewhere to go before the screens exist, and the brief
says not to build placeholder features.

**Decision.** `PlannedScreen` renders the real `PageHeader` plus an empty state naming
the milestone: "My learning arrives in M4". It is never a half-built version of the real
screen, and it is replaced wholesale.

**Consequence.** A review can tell "not built yet" from "built and broken" at a glance,
and the shells can be exercised across all 34 routes today.

---

## 035 — Validation copy is written, and a test enforces it

**Context.** Zod's defaults — "Invalid email address", "Too small: expected string to
have >=1 characters" — are exactly the vague, technical wording the voice rules exclude,
and validation messages are the copy people hit most often.

**Decision.** Every user-facing request schema carries written messages, set on the
schema rather than per form so every form says the same useful thing. A contracts test
fails on any message matching a zod default pattern.

**Consequence.** The test immediately caught two fields I had missed (`confirmPassword`
and the link tokens). `EmailSchema` now says "Enter a valid email address, like
you@company.com" everywhere it is used.

---

## 036 — Persisted UI flags read through useSyncExternalStore

**Context.** The admin sidebar's collapsed state persists. Reading storage in an effect
and calling setState is a cascading render (the react-hooks rule flags it); reading it in
a `useState` initialiser is a hydration mismatch, because the server has no storage.

**Decision.** `useStoredFlag` reads through `useSyncExternalStore` with the default as
the server snapshot, and also listens to `storage` events so another tab's change moves
this one.

**Consequence.** Same pattern as the reduced-motion hook and the token readout. Any
future persisted preference uses it rather than inventing a third approach.

---

## 037 — The brand mark keeps literal hex

**Context.** The brand kit landed with a real mark (direction C, "Learning Path"), and
`BrandMark` inlines it as SVG circles in leaf green and reward gold. That trips the
ESLint rule banning hex literals in components.

**Decision.** The rule is disabled for those two constants only, with the reason in the
file: these are fixed brand identity rather than theme values. A logo that changed colour
with the theme would stop being the logo — it has to look the same on a dark surface, in
an email and on a printed certificate, none of which read CoreLearn's CSS variables.

**Consequence.** The rule keeps its value everywhere else. `BrandMark` also encodes the
brand kit's own rule that the mark drops from six dots to four below 40px, so callers do
not have to remember it.

---

## 038 — Media Chrome over Vidstack for the video player

**Context.** Section 16 left the player open: "Evaluate Media Chrome and Vidstack, record
the choice." The deciding factor turned out to be release hygiene rather than features.

**Decision.** Media Chrome (`media-chrome` 4.19.2) with `hls-video-element` for HLS.

`@vidstack/react` publishes **0.6.15** on `latest` and only ships 1.x under the `next`
tag. Installing it normally gets a version two majors behind the line the project
actually develops, and a core product surface should not sit on a pre-release tag.
Media Chrome is on a stable, recently published line, ships a typed `media-chrome/react`
entry, and is accessible by default. Composing it with `hls-video-element` keeps the
player and the streaming concern separable, which matters because the hosting provider
(Mux or Cloudflare Stream) is still open.

**Consequence.** Verified against the real HLS test stream: the stream loads
(`readyState` 4, 635s), all nine controls render, and resume lands on the exact second.
The `VideoProvider` interface for signed playback is still phase 2 and unaffected by
this choice.

---

## 039 — Completing a unit invalidates the screen you are looking at

**Context.** Finishing a lesson wrote to the store correctly — the enrolment moved to
67% — and the player carried on showing 50% and a "Mark complete" button. The bug was
in `useCompleteUnit`: it invalidated home, my learning, the enrolment and the course
detail, but not the player's own `progress.unit` query or the outline.

**Decision.** `completionKeys` includes `[QUERY_KEY_ROOT, "progress"]` and
`[QUERY_KEY_ROOT, "courses", "outline"]`, matched by prefix so any unit and any course
are covered without threading ids through the hook.

**Consequence.** Verified end to end: home said "Next up: Reporting an incident · 22 min
left" before, and "An engineer talks through a near miss · 17 min left" after. Worth
noting the failure mode — a mutation that works and a UI that does not move looks
exactly like a broken mutation, and only reading the store told them apart.

---

## 040 — Position reports invalidate nothing

**Context.** `useRecordProgress` fires every few seconds while a video plays, and it was
invalidating home, my learning and the course detail each time.

**Decision.** It invalidates nothing. A position report changes no derived value —
not progress percent, not minutes remaining, not status — so there is nothing to
refetch.

**Consequence.** Watching a video no longer refetches the whole home page on a timer,
and the player is not fighting a refetch for the position it just reported. Found while
fixing 039; the two are the same mistake in opposite directions — one invalidated too
little, the other too much.

---

## 041 — `toId` is where strings become ids

**Context.** The branded `Id` type kept rejecting route params and props, which are
plain strings.

**Decision.** `toId(value)` validates and brands, and is called where a string enters a
request — not scattered through the call stack.

**Consequence.** This is what the brand is for: an unvalidated string cannot reach the
API by accident, and the conversion has one obvious home. The friction was the type
system doing its job rather than getting in the way.

---

## 042 — Reading units complete on an observer, not a scroll handler

**Context.** "Reached the end" is the completion rule for a text unit.

**Decision.** An `IntersectionObserver` on a sentinel after the last paragraph.

**Consequence.** A short lesson that fits on screen completes immediately, which is
correct and which a scroll listener gets wrong by waiting for a scroll that never
happens. Most of the seeded reading units are short, so this is the common case rather
than the edge one.

---

## 043 — Questions a person marks are out of the denominator

**Context.** `gradeAnswer` returns false for `FREE_TEXT`, because nobody has marked it
yet. That zero was counted against the total, which made "Check your thinking" — pass
mark 70, one free-text question in three — impossible to pass however well you did.

**Decision.** The score is earned points over _auto-markable_ points. A written answer
is recorded, shown on the results screen as "With your trainer", and named in the score
panel as not counted.

**Consequence.** A provisional score that can move when a person marks the rest. That is
the honest reading — the alternative is telling a learner they scored 67% on work that
nobody has looked at. A quiz whose questions are _all_ free text scores 0 out of 0 and
does not pass, which is right: there is nothing to pass yet.

---

## 044 — Ordering questions are shuffled, and the order on screen is the answer

**Context.** `ORDERING` items are stored in the correct order — the contract says so —
and `stripAnswerKey` handed them over untouched, so the answer arrived pre-filled.

**Decision.** Two halves. The mock shuffles deterministically from the question id, so
the order is stable across refetches and identical on the server and the client. And an
untouched ordering question counts as answered with the order displayed, via
`effectiveAnswer`.

**Consequence.** The question is a question, and a learner who agrees with the order
they were shown can press Next instead of having to drag something and drag it back. A
real API would shuffle per attempt; per question is the version that survives a
refetch mid-quiz.

---

## 045 — A submission is a thread, not a row

**Context.** M5 needed a submission timeline, and `Submission` only held the current
state. Worse, `assignments.submit` pushed a second row on a resubmit while
`mySubmission` returns the first match — so a resubmission was written and then never
seen again.

**Decision.** `SubmissionSchema` gains `history: SubmissionEvent[]` (submitted / graded
/ returned, with actor, date and note). Submitting replaces the row in place and appends
an event; grading appends one.

**Consequence.** The learner can still read the feedback that sent the work back after
they have replaced the work, which is the whole point of a resubmission. This is an
additive contract change rather than a new table, so it costs nothing to reverse. The
alternative — keeping only `feedback` — meant the note vanished the moment it was acted
on.

---

## 046 — `SubmissionFile.url` is an AssetPath, not a URL

**Context.** The field was `UrlSchema`, and the mock returns `/media/sample-guide.pdf`
for an attached file. Every submission with a file threw on parse.

**Decision.** `AssetPathSchema`, which already exists for exactly this — bundled assets
have no origin. Phase 2 returns signed absolute URLs, which it also accepts.

**Consequence.** Found by a test rather than by a reviewer, which is the argument for
having written the test.

---

## 047 — Instant feedback costs a round trip

**Context.** The learner's copy of a quiz has the answer key stripped, so the browser
cannot mark its own work.

**Decision.** `quizzes.checkAnswer(quizId, answer)` grades one answer server-side.
Untimed quizzes use `INSTANT`; timed ones hold feedback to the end, so both paths are
reviewable.

**Consequence.** A request per question instead of none, which is the price of not
shipping the answers to the browser. Timed assessments read as tests and should not be
interrupted anyway, so the two settings line up with how the quizzes are meant to feel.

---

## 048 — The phase to show is derived from the attempt, not stored

**Context.** A timed attempt must not be resettable by reloading the page. The first
version resumed an open attempt from an effect, which the React Compiler lint rules
correctly flagged as derived state.

**Decision.** The attempt lives on the server from `start`. `phase` is null until the
learner does something, and `phase ?? (activeAttempt ? "question" : "intro")` decides
what renders. Resuming needs no effect and cannot race the query.

**Consequence.** Reloading a timed quiz drops you back into it with the clock where it
should be. Answers are still local, so a reload loses them — the honest fix is a
per-answer endpoint, and until then the clock, not the answers, is the thing worth
protecting.

---

## 049 — The player stops claiming Space

**Context.** `usePlayerShortcuts` bound Space to play/pause on `document` and called
`preventDefault`. Space activates a focused button, ticks a checkbox and picks up a
dnd-kit drag handle — so with the player mounted, none of that worked. The quiz's
drag-to-reorder question was unusable by keyboard, and so was every button on every
lesson page.

**Decision.** Space is only play/pause when focus is not already on something that
responds to it.

**Consequence.** A defect the player shipped with in M4 and that only surfaced once a
lesson contained a control worth pressing Space on. Worth noting what it cost to find:
nothing in the code looked wrong, and the automation tool's key events are keyless, so
the proof came from dispatching a properly-formed KeyboardEvent by hand.

_Still open:_ WCAG 2.2 SC 2.1.4 wants single-character shortcuts to be switchable off,
remappable, or focus-scoped. `j`/`k`/`n`/`f`/`?` are none of those. A toggle in the
shortcut sheet is the cheap fix and belongs with the next player work.

---

## 050 — Celebration hides what it is not celebrating

**Context.** The quiz results panel was wrapped in `<Celebration active={passed}>`.
Celebration keeps its children at `opacity-0` until it fires, so a learner who had just
failed saw an empty space where their score should have been.

**Decision.** A local `Reveal` that only wraps in `Celebration` when there is something
to celebrate, and renders the panel plainly otherwise.

**Consequence.** Left `Celebration` alone — the reveal is deliberate for a badge
unlock, and the dev showcase depends on it. The lesson is that a component which
renders its children invisible by default is a trap for the next caller, and the comment
on it now says so.

---

## 051 — The certificate is one layout, drawn in container units

**Context.** `CertificateTemplate` carries positioned fields, but no learner-facing
endpoint returns a template, and the designer that would drive it is M8.

**Decision.** A fixed landscape-A4 box sized in `cqw` against a container query, so the
same component is a thumbnail in the list and a document on the detail page. Marked
`aria-hidden` in the list, where the caption beside it already says everything.

**Consequence.** One layout until the designer exists, and no screen reader reading
every certificate twice. "Download" is `window.print()` with a print stylesheet, because
that genuinely produces a PDF and a button labelled Download that produced nothing would
not.

---

## 052 — Play/pause has to know what a video element is

**Context.** The player's space-bar handler did
`document.querySelector<HTMLMediaElement>("video, audio")`. Video units render
`<hls-video>`, a custom element that keeps its `<video>` in shadow DOM, so the selector
matched nothing and the shortcut had never worked on the unit type it exists for.

**Decision.** Query `hls-video` too and use the media API it proxies.

**Consequence.** Two bugs in one handler — 049 was it firing when it should not, this is
it not working when it should — and neither was visible without pressing the key on a
real page. Reaching into the document from the orchestrator is what made both possible;
when the player next gets attention, the unit components should own their own media and
hand the player a callback.

---

## 053 — The leaderboard's controls have to change something

**Context.** `gamification.leaderboard(scope, period)` took both arguments and used
neither: it always ranked every opted-in learner by lifetime points. Two segmented
controls sat above a list that never moved.

**Decision.** Scope narrows to the groups the viewer is in; period sums only the points
events inside it. Anyone on zero for the period is left off rather than padding the
board with ties at the bottom.

**Consequence.** "My team" and "This week" now answer different questions, which is the
only reason to offer them. A control that does nothing is worse than no control — it
teaches people the app is lying to them, and they stop trusting the ones that work.

---

## 054 — Reduce motion was a setting that did nothing

**Context.** `theme.css` honours `data-reduce-motion="true"`, `useReducedMotion` reads
it, and `UserPreferences.reduceMotion` has been in the contract since M2. Nothing ever
set the attribute.

**Decision.** `MotionPreference` mounts inside the providers, watches the session and
mirrors the preference onto `<html>`. It only ever sets the attribute — a false
preference deletes it rather than writing `"false"`, so the OS-level
`prefers-reduced-motion` media query keeps working on its own.

**Consequence.** Three correct pieces that had never been connected. Worth remembering
that "the contract has a field for it" and "the app does it" are different claims, and
only one of them is visible on screen.

---

## 055 — Opting out hides you from the board, not the board from you

**Context.** The leaderboard needed a state for someone who has not opted in.

**Decision.** The board renders in full; a panel above it explains that their points
still count towards level and badges, and offers to join. Opting in or out is available
from the leaderboard itself as well as from settings.

**Consequence.** The setting is about being ranked in front of colleagues, which is a
real thing to be uneasy about — it is not a request to be denied a page. Putting the
switch where the consequence is visible means nobody has to go hunting in settings to
undo a decision they just regretted.

---

## 056 — A timestamped note links to its second

**Context.** Notes store `positionSeconds`, and the Notes page wanted to link back to
the moment. The player only ever resumed from saved progress.

**Decision.** The note links to `?t=<seconds>`, and the player prefers that over the
saved position.

**Consequence.** The timestamp was being captured and thrown away, which made the
capture pointless. Someone who followed a link asking for 1:35 gets 1:35, not wherever
they happened to stop last time.

---

## 057 — Settings save on the spot, and the profile does not pretend

**Context.** A page of toggles needs a save model.

**Decision.** Each toggle saves immediately; the header announces "Saving…" then
"Saved" in a live region. Name, email and organisation are read-only, with a line
saying they come from the organisation.

**Consequence.** No Save button means no way to lose work by navigating away. The
read-only profile is the honest version — those fields come from the identity provider
in phase 2, and an input that cannot save is worse than a value that says why.

---

## 058 — Earned badges lead, locked badges follow

**Context.** The first build put locked badges first, on the theory that a goal is more
actionable than a souvenir.

**Decision.** Reversed after looking at it. Earned first.

**Consequence.** Achievements is the page you open to see what you have done; opening it
to a wall of locks answers a question nobody came with. The locked ones stay fully
legible below, with their criteria visible, which is what the brief actually asked for.

---

## 059 — Authoring mutations answer with the whole course

**Context.** M7 needed section and unit CRUD, which the ApiClient had none of:
`courses.update` covers metadata and nothing else. Every builder edit changes something
outside the thing it touched — renaming a section shifts no lesson, but deleting one
renumbers everything after it, and adding a lesson changes the course's own
`unitCount` and `estimatedMinutes`.

**Decision.** `sections.*` and `units.*` all return `CourseDetail`. The hooks write that
straight into the cache with `setQueryData` and invalidate only the learner-facing
views, which are shaped differently and which nobody is looking at.

**Consequence.** A drag does not flicker back to its old position while a round trip
lands, and no screen can end up showing a stale count. The cost is a bigger response
than the edit warranted; at this size that is cheaper than the refetch it replaces.

---

## 060 — Reordering takes the whole list, and a move is a reorder

**Context.** A builder needs four operations that all look different: reorder inside a
section, move to another section, move up, move down.

**Decision.** One call — `units.reorder({ sectionId, unitIds })`. The units named belong
to that section afterwards, wherever they were before.

**Consequence.** Cross-section drag and within-section drag are the same mutation, so
there is one code path to get right rather than three. The "Move to section" menu and
the "Move up/down" items are the same call with a different list, which is what makes
the keyboard path free rather than a second implementation.

---

## 061 — A new unit is a placeholder, not an empty one

**Context.** Unit content is a strict discriminated union, and `course.ts` says why in
its own docblock: a VIDEO unit cannot be constructed without a playback URL. So
`units.create` cannot produce an empty unit.

**Decision.** New units are seeded with real, deliberately recognisable placeholder
content, and `publishCheck` emits `EMPTY_UNIT` — already in the contract's enum,
previously never raised — while the content still matches those exact values.

**Consequence.** The guarantee the union exists for survives, and a half-built course
cannot be published by accident. Matching on the placeholder rather than on emptiness
is what lets a deliberately short lesson through. Phase 2 does this with a `draft` flag
set at creation and cleared on first edit; the sentinel is the mock's stand-in and the
comment says so.

---

## 062 — Saving a quiz throws away its attempts

**Context.** Editing a quiz's questions invalidates every mark ever produced against it.

**Decision.** `quizzes.save` deletes the attempts, and the editor says so — in the
footer, next to the button, and only once there is an unsaved change to warn about.

**Consequence.** The alternative is showing a learner a score against questions that no
longer exist, which is worse than losing the record. It also makes `save` a heavier
action than it looks, which is exactly why the warning is next to the button rather
than in a tooltip.

---

## 063 — Drag is the fast path, never the only one

**Context.** dnd-kit's keyboard sensor reorders within a container. It has no concept of
a neighbouring one, so a lesson cannot be moved between sections by keyboard.

**Decision.** `SortableGroups` says so in its own docblock and requires callers to
provide another route. The builder's lesson menu carries "Move to section" and the
section menu carries "Move up" and "Move down".

**Consequence.** Every drag has a keyboard equivalent that is not a drag. The
announcements were rewritten to say positions — "lesson 3 of 5 in section 2" — because
the default reads the raw item id aloud.

---

## 064 — The dashboard was dividing by the wrong population

**Context.** `activeLearners30Days` counted every user with recent activity, including
admins and instructors. `totalLearners` counted only learners.

**Decision.** Both over learners.

**Consequence.** The screen said "38 of 35 learned something this month" — a number it
cannot draw and nobody can believe. Found by looking at the page rather than the code,
which is the same way the last four of these were found. It is now a test.

---

## 065 — The enrolment wizard enrolled nobody

**Context.** `enrollments.create` called `preview` and returned its count. It created no
enrolments and no progress rows.

**Decision.** A shared `#enrol` helper builds the enrolment and its per-unit progress,
and is used by self-enrolment, the admin wizard and a group's auto-enrol list. `create`
returns what it actually created, not what it was asked for.

**Consequence.** This is the worst shape a bug can take: the screen said "42 enrolled"
and it was a lie that nobody would notice until somebody asked why their team had no
courses. It is now three tests — the count matches the preview, the rows exist, and a
second pass creates nothing.

---

## 066 — Membership and auto-enrolment are set, not accumulated

**Context.** Groups needed create, rename, membership and an auto-enrol list.

**Decision.** `setMembers` takes the whole membership, the same way `units.reorder`
takes a whole section. Saving a group's auto-enrol list applies it to the people
already in the group, not only to whoever joins next. Leaving a group unenrols nobody.

**Consequence.** "Everyone in Field Engineers takes Safety" is true of everyone in
Field Engineers, which is what the sentence says. The asymmetry — joining enrols,
leaving does not unenrol — is deliberate: somebody part-way through a course should not
lose it because their team was reorganised, and it is stated on the screen rather than
left to be discovered.

---

## 067 — UserDetail carries status; UserSummary does not

**Context.** The admin profile screen needs to offer Deactivate or Reactivate, and
`UserSummary` — which `UserDetail` wrapped — has no status field.

**Decision.** `status` went on `UserDetail`, not on `UserSummary`.

**Consequence.** `UserSummary` is shared with leaderboard rows and activity lines,
which have no business knowing whether an account is disabled. Widening the shared type
to serve one admin screen would have leaked it into every learner-facing list.

---

## 068 — Revoking is a real deletion, and says so

**Context.** Admins need to withdraw a certificate that should not have been issued.

**Decision.** `certificates.revoke` removes it, so `/verify/[code]` returns NOT_FOUND.
The screen asks first and states the consequence in the confirmation.

**Consequence.** A revoked certificate that still verified would be a certificate that
was not revoked. There is no undo, which is why the confirmation says what happens
rather than just asking whether you are sure.

---

## 069 — A path keeps its slug when it is renamed

**Context.** `paths.save` could recompute the slug from the title on every rename.

**Decision.** It does not. Slugs are generated once, at creation.

**Consequence.** A path's URL is in links people have already sent each other, and
renaming "First 30 Days" to "Your First Month" should not break them. The builder says
so next to the title field rather than leaving it as a surprise.

---

## 070 — The setting toggle moved into the design system

**Context.** The learner settings screen had a `role="switch"` toggle defined inline.
The admin gamification and settings screens needed the same control.

**Decision.** `SettingToggle` lives in `packages/ui`, and both sides use it.

**Consequence.** One implementation of the switch semantics rather than three that
drift. Found while building the second copy, which is the right time to notice.

---

## 071 — Export writes a real CSV, with a byte-order mark

**Context.** Reports needed an export. The data is already in the page.

**Decision.** A Blob download built in the browser. Values are quoted and internal
quotes doubled, and the file starts with a UTF-8 BOM.

**Consequence.** Excel reads a BOM-less UTF-8 CSV as Latin-1 and turns every accented
name into mojibake, which on a staff list is most of them. The BOM is built with
`String.fromCharCode(0xfeff)` rather than written literally — an invisible character in
the source is one an editor or a tool will eventually eat, and this one did twice.

---

## 072 — The contact form composes an email instead of posting

**Context.** The marketing site has no API to post to. Phase 2 is where that lands.

**Decision.** A real, validated, accessible form whose submit opens the visitor's mail
client with the fields filled in. The button says "Compose the email", and the address
is on the page as plain text for anyone whose browser has no mail handler.

**Consequence.** The three dishonest options were a form that swallows the message, a
disabled button labelled "coming soon", and a fake success screen. This one works
today. It is also the reason the address appears twice — a mailto that does nothing on
a locked-down machine needs an escape hatch, not a shrug.

---

## 073 — Every footer link goes somewhere that exists

**Context.** A marketing footer conventionally carries Careers, Blog, Status, Changelog.

**Decision.** Four pages exist, so the footer has four links.

**Consequence.** A footer padded with 404s is the oldest tell that a site is a mock-up.
The copyright line said what this was — "a demonstration product, not a real company" —
rather than implying a company behind it.

**Amended when the site was live (COR-66, F-29).** There is a company behind it now, so
the copyright line names it: CorepathBPO. The contact addresses were at `corelearn.example`,
a reserved domain that no mail can reach. The owner gave one address for everything,
`support@corelearn.academy`, so `lib/site.ts` has one, not a general and a sales one. On
`/contact`, the procurement and security card opens a message with that subject instead of
printing the same address twice. Both are plain values, not environment settings: they are
the same in every deployment, and there is nothing to forget to set. The marketing specs
fail if the old line, a `.example` address or any other `mailto:` comes back.

---

## 074 — The app's URL comes from the environment

**Context.** The M0 placeholder hardcoded `http://localhost:3001` for "Open the app".

**Decision.** `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_SITE_URL` in `lib/site.ts`, with
localhost defaults and a committed `.env.example`.

**Consequence.** One build works in development and in production. `SITE_URL` also
drives `metadataBase`, the canonicals and the sitemap, so those cannot point somewhere
different from the site they are on.

---

## 075 — The sitemap is generated from the nav

**Context.** A sitemap is a second list of the site's pages, and second lists rot.

**Decision.** `sitemap.ts` maps over the same `NAV_LINKS` the header and footer render.

**Consequence.** Adding a page to the nav adds it to the index. The only way to have a
page missing from the sitemap now is to have it missing from the navigation too, which
is a different and more visible bug.

---

## 076 — Sign in stays visible at every width

**Context.** The mobile header had room for the brand, one action and a menu button.

**Decision.** "Sign in" stays out of the menu; "Start free" and the nav collapse into it.

**Consequence.** The commonest reason somebody arrives here already knowing what
CoreLearn is, is to get into it. Burying that behind a hamburger costs more than the
space it saves. The mobile panel is a disclosure rather than a modal — for four links,
a focus trap and an escape key are ceremony.

---

## 077 — The single-key shortcuts have an off switch, and it stores "off"

**Context.** The player binds `j`, `k`, `n`, `f` and `?` at the document. WCAG 2.2
SC 2.1.4 gives three ways to satisfy this: switch them off, remap them, or make them
active only while a component has focus. Document-level binding rules out the third.

**Decision.** A switch on the shortcut sheet, reachable from a visible keyboard button
in the header as well as from `?`. The flag stores the _off_ state, in
`corelearn.player.shortcutsOff`.

**Consequence.** Remapping is the better answer and a much larger one — a key-capture
UI, a stored map, conflict detection. Switching off is the smallest thing that meets
the criterion. Storing "off" rather than "on" means the hook's `false` default, which
is also what the server renders before storage is read, means "shortcuts on", so nobody
loses them to a hydration flash. The visible button matters more than it looks: the
switch lives on the sheet, and reaching it only by pressing `?` would strand exactly
the person who had just been surprised by a shortcut.

---

## 078 — Discarding unsaved work is a question, not a side effect

**Context.** The lesson and quiz editors are sheets. Escape, the X and a click outside
all closed them, and every one threw the draft away without a word.

**Decision.** `onOpenChange(false)` is intercepted when the form is dirty and shows an
inline bar inside the sheet: Save them, Keep editing, Throw them away. Page-level forms
(course settings, path builder, group detail) attach a `beforeunload` listener while
dirty, via `useUnsavedChangesWarning`.

**Consequence.** Consistent with the destructive confirmations elsewhere — there is
still no `window.confirm` anywhere in this codebase. The listener is only attached while
there is something to lose, because a page that always has one may be treated as
ineligible for the back-forward cache. This does not cover an in-app link away from a
dirty form: Next's client router does not fire `beforeunload` and App Router has no
supported way to block a navigation, so those screens also say "Unsaved changes" on the
page rather than relying on the browser.

---

## 079 — Rich text is edited as rich text

**Context.** Lesson content and the course description are stored as HTML and rendered
with `dangerouslySetInnerHTML`. Authors were typing raw HTML into a monospaced textarea,
under a note promising an editor "in M10".

**Decision.** The lazy Tiptap editor built in M1 is wired into both. `Placeholder` now
comes from `@tiptap/extensions`; `@tiptap/extension-placeholder` is published from
`packages-deprecated` in Tiptap 3.

**Consequence.** The stored shape does not change, so nothing else had to move. Tiptap
only serialises nodes in its schema, which closes the hole where an author could paste
a `<script>` into a field that is injected as HTML — a side effect worth naming, not a
substitute for sanitising on the server in phase 2. The visible label is a `<span>`
rather than a `<label>`: the editing surface is a contenteditable div, `for` only binds
to form controls, and an association that silently is not one is worse than none. The
editor carries the same words as its accessible name.

---

## 080 — Written quiz answers go in the grading queue, beside assignments

**Context.** M5 left free-text questions out of the score, because counting them as
zero made "Check your thinking" — pass mark 70, one written question in three —
impossible to pass. Correct arithmetic, and the learner never got the marks either.

**Decision.** `QuestionResult` gains `needsMarking` and `markerComment`; `QuizAttempt`
gains `awaitingMarking`. `quizzes.markingQueue()` returns one row per waiting answer,
and `quizzes.markAnswer()` rescores the attempt. The grading screen shows both kinds in
one list, oldest first, with a different sheet behind each.

**Consequence.** One queue because the person marking has one question — what is still
waiting — and two screens would mean checking both to answer it. A row per answer, not
per attempt, because an attempt with two written questions is two decisions. A blank
written answer is _not_ queued: there is nothing to read, so it counts as a miss like
any other, which also stops leaving it blank being free. Marking uses points rather
than a percentage — that is the unit the question was written in — and the box starts
empty, because a box pre-filled with full marks is a box an inattentive marker submits.

---

## 081 — A pass is only claimed when it cannot be withdrawn

**Context.** With the written question out of the denominator, a learner who got every
automatic answer right scored 100% on submit. On "Check your thinking" a zero from the
marker lands the same attempt at 67%, under the pass mark.

**Decision.** While anything is waiting, `score` is the marked part over the marked
points, but `passed` is computed over _every_ point — so it is true only when the pass
mark is already cleared whatever the marker decides. The results screen says "Waiting on
your trainer" rather than passed or failed, and the attempt list says "Being marked".

**Consequence.** Telling somebody they passed on Monday and taking it back on Thursday
is worse than making them wait. It also means the pass can arrive late, so marking the
last answer completes the lesson through the enrolment rather than the signed-in user —
the person marking is not the person who sat it.

---

## 082 — Playwright runs against the dev servers, Chromium only

**Context.** End-to-end tests need the app running. `next dev` refuses to start a
second server from the same directory, so a config that insisted on its own ports could
not run while anybody had the app open.

**Decision.** One config, two projects, on the ports `pnpm dev` already uses, with
`reuseExistingServer` outside CI. Chromium only.

`WEB_PORT` and `WEBAPP_PORT` move the ports, for a machine where something else has
3000 — Docker Desktop, in the case that prompted it. The servers are started by calling
`next dev` directly rather than the apps' `dev` scripts, because those pin `--port` and
a second `--port` on the command line loses to the first.

**Consequence.** A developer with the app open just runs the tests. These cover flows,
not rendering — the four designed states of each screen are reviewed by eye — so two
more engines would triple the run for no extra information about whether enrolling
somebody works. Signing in is one helper writing the dev toolbar's sessionStorage key
before the first script runs; when the API lands, that is the only function that changes.

---

## 083 — axe runs on one screen of each shape, not on every route

**Context.** An accessibility sweep can be a checkbox or a list nobody reads.

**Decision.** 18 screens: home, a list, a detail, the player, a builder, a table, a
form, a report, on both shells, plus the four marketing pages, plus 375-wide runs of
the player and the pricing page. Limited to the WCAG 2.2 A and AA rule tags.

**Consequence.** The shells and components are shared, so a violation in the sidebar
would otherwise appear forty times. It found three buttons in the player with no
accessible name below 640px, where the labels are hidden to fit a phone. axe catches
perhaps a third of what an audit would, so a green run is a floor: contrast, focus
order and the keyboard paths are still checked by hand.

---

## 084 — `next typegen` runs before lint and typecheck

**Context.** `typedRoutes` writes `.next/types` as routes are compiled, so after a
cleared cache the generated route map covered only the pages the dev server had
happened to serve. Four `as never` casts were then reported as unnecessary assertions,
and would have been reported as necessary again on the next run.

**Decision.** A `typegen` task in both Next apps, which `lint` and `typecheck` depend
on in `turbo.json`.

**Consequence.** Lint and typecheck no longer depend on what somebody has browsed.
`next typegen` generates the definitions without a full build, so the cost is a few
seconds and turbo caches it.

---

## 085 — A brand colour is a hue to keep, not a palette to obey

**Context.** An organisation gives us one hex. Everything green in the interface has to
become it, and no text-on-colour pair may drop below AA — but a single colour cannot
serve as a button fill, a link and a tinted row at once. A pale yellow is a fine fill
and an illegible link.

**Decision.** `deriveBrandTokens` in `packages/ui/src/lib/brand.ts` searches for each
derived token instead of computing it. Lightness walks away from the brand, in 0.004
steps, until the pair it belongs to clears its threshold; chroma tapers with the
distance travelled and is pulled back at each step to stay inside sRGB. The search
measures the _rounded_ hex, because eight bits per channel is what ships — a teal that
passes at 4.502:1 in full precision lands at 4.487:1 once written down.

**Consequence.** The hue survives, which is what people recognise as their colour;
lightness is given up, which nobody remembers. The fill is the brand hex exactly, since
a fill has no contrast requirement of its own — only what sits on it does. Every
guarantee is a test: `brand.test.ts` runs the same thresholds `theme.test.ts` holds the
hand-built palette to, over fourteen inputs picked to be awkward rather than
representative, including pure yellow, near-black and a grey with no hue at all.

---

## 086 — The default green is not generated

**Context.** The generator handles `#7bc043` as well as anything else, and produces a
palette near — but not equal to — the one in theme.css.

**Decision.** On the default colour, `BrandTheme` clears its properties and leaves the
stylesheet alone. `DEFAULT_BRAND` is asserted against `--primary` by the theme test.

**Consequence.** A designer picked those values and nudged them; regenerating them
would make the tokens in theme.css decorative and the contrast test that reads them
would stop describing what anybody sees. It also means the common case — nobody has
changed the colour — does no client-side work and cannot flash.

---

## 087 — Only the primary family moves

**Context.** "Tenant theming" could mean the whole palette.

**Decision.** The brand colour drives `--primary` and its family, the ring, the accent
and the numbered scale. Surfaces, text, status colours and the chart series stay.

**Consequence.** Surfaces are what the derivation measures against; letting an
organisation set those too would mean re-deriving everything against everything, and
nothing in the brief asks for a white-label product. The chart series are a categorical
palette chosen to be mutually distinguishable, and rebinding chart-1 to an arbitrary
hex could make two series read as the same colour — a guarantee the theme test makes
about the default palette and could not make about a generated one. The CoreLearn mark
stays CoreLearn's, for the reasons already in `brand.tsx`; an organisation's own logo is
a separate slot that is not built.

---

## 088 — The colour is painted from a cache before the first frame

**Context.** In phase 1 the tenant is fetched by the client, so the palette cannot be
known at render time. Every load would start green and turn, on every page, forever.

**Decision.** `BrandTheme` caches the derived tokens in localStorage; a small inline
script in `<head>` applies them before the body is parsed.

**Consequence.** `next/script` cannot do this. A `beforeInteractive` script is not
inlined at all: Next pushes it onto a `self.__next_s` queue drained by its own runtime,
which is long after first paint — the e2e test that loads a page at the mock's slowest
latency and reads the token right after DOMContentLoaded is what told the two apart.
The script also has to sit in `<head>`; from `<body>` React warns on every client
render that scripts created that way never execute. Phase 2 renders a `<style>` from
the request's tenant and deletes both this and the component.

---

## 089 — The brand field shows what it is going to do

**Context.** An administrator picks a hex from a brand guideline, and the guideline has
nothing to say about contrast. The derivation will darken a pale colour for text.

**Decision.** The settings screen previews a button, a link and a selected row in the
derived colours, and names the adjustment: "Text and focus rings use #8b6f00 — the
closest shade of it that stays readable, at 4.5:1 against the page."

**Consequence.** Somebody who is not told will report it as a bug, or keep nudging the
hex until the _text_ looks right and the buttons come out wrong. The measured ratio is
computed against the same surface constant the derivation used, so the number shown is
the number that was guaranteed rather than a second opinion about it.

---

## 090 — A logo replaces the product's mark rather than sitting beside it

**Context.** `Tenant.logoUrl` had been in the contract since M2 with nothing rendering
it, so every screen wore the CoreLearn mark whoever was using it.

**Decision.** `TenantLogo` renders the organisation's logo wherever the product mark
would otherwise go, falling back to the mark when there is no logo or it fails to load.
In a shell header the logo stands alone; without one, nothing changes.

**Consequence.** A logo almost always contains the organisation's name, and setting the
two side by side reads as a mistake. The fallback is silent on purpose: a logo that
404s would otherwise leave a broken-image icon in the header of every screen, and the
settings screen — the only place it can be fixed — says so instead.

The product name in the header is a different question and is left alone: an
organisation with a logo still sees "CoreLearn" nowhere in the shell, but one without
sees it exactly as before. Renaming the product for a tenant is white-labelling, which
is a decision rather than an implication of a logo slot.

---

## 091 — The logo is a plain `<img>`, and an address rather than an upload

**Context.** `next/image` is the default for images in this app, and `logoUrl` was
typed as an absolute URL.

**Decision.** A plain `<img>`, with the lint rule disabled and the reason written down.
`logoUrl` widened to `AssetPathSchema`, the same precedent as `SubmissionFile.url` in
M5. The settings field takes an address and says plainly that uploading one needs file
storage, which arrives with the API.

**Consequence.** `next/image` would either refuse a remote host that is not listed in
`remotePatterns` — and an administrator's logo is by definition not listed — or proxy
it through our own server, which means fetching an arbitrary address on their behalf.
Neither is worth it for one small image that is already the size it needs to be. The
widened type is what lets the seed ship a bundled stand-in logo, so the slot has
something in it without a reviewer having to find a URL.

---

## 092 — The logo is decorative wherever words already name the organisation

**Context.** An `<img>` with alt text next to a heading saying the same thing is a
stutter for anyone listening rather than looking.

**Decision.** `TenantLogo` takes `decorative`. The sign-in screen and the certificate
pass it, because both name the organisation in text beside the logo. The shell header
does not, because there the logo is the only thing that says whose product this is —
and the link around it takes that as its own name, which is why the hardcoded
`aria-label` came off.

**Consequence.** Every surface names the organisation exactly once.

---

## 093 — The verification page keeps CoreLearn's mark

**Context.** Everywhere else the organisation's logo replaces ours. The public
certificate check is the exception.

**Decision.** It keeps the CoreLearn mark. The issuer is named in the result.

**Consequence.** An auditor on that page is checking a claim the organisation made, and
a verification page wearing the organisation's own logo is the organisation vouching
for itself. The whole value of the page is that it is not them.

---

## 094 — `next typegen` belongs in the scripts, not only in the pipeline

**Context.** 084 made `lint` and `typecheck` depend on a turbo `typegen` task. Running
`pnpm --filter @corelearn/webapp lint` directly skips turbo, and so skips typegen, and
so reports four `as never` route assertions as unnecessary — which they are not.

**Decision.** `next typegen &&` moved into the apps' own lint and typecheck scripts.

**Consequence.** The guarantee no longer depends on which command somebody typed. The
turbo task stays for anyone who wants the types without the check.

---

## 095 — The organisation's name is the product name, and there is no second field

**Context.** "CoreLearn" was written into the header, the welcome screen, the settings
descriptions, the notification copy and the browser tab. Somebody signing in at
Northwind is at Northwind, and being told about a company they have no relationship
with is the vendor talking over them.

**Decision.** `useOrgName()` returns `tenant.name`, and every user-facing mention of the
product uses it. No separate `productName` field.

**Consequence.** Plenty of organisations would call theirs "Northwind Academy" rather
than "Northwind Group", and that is a real feature — a second field, a second thing to
keep current, a second thing to get wrong. Nobody has asked for it, and the
organisation's name is the honest default until they do. Adding it later changes one
hook.

The vendor's name stays as the fallback, because the only moment it shows is before the
tenant has loaded, and on a failed shell or a sign-in screen "CoreLearn could not load"
is the truthful thing to say: the tenant is exactly what we failed to fetch.

---

## 096 — Which mentions become a name, and which just go

**Context.** Substituting the organisation's name into every sentence makes some of
them worse. "How Northwind Group behaves for you" is not an improvement on "How
CoreLearn behaves for you"; it is the same awkwardness with a different noun.

**Decision.** Two rules. Where the product is a _place you are in_ — "Welcome to
Northwind Group", "Everything Northwind Group has told you" — the name goes in. Where
it is a _system that behaves_ — "How this behaves for you", "How this works for
everyone in this organisation" — the name comes out and nothing replaces it.

**Consequence.** Shorter copy in several places, and no sentence that reads like a mail
merge. The admin dashboard's "five things that turn an empty CoreLearn into a working
one" became "five things that take this from empty to running", which is better English
than either version with a name in it.

---

## 097 — Without a logo, a monogram rather than our mark

**Context.** The logo slot fell back to the CoreLearn mark. Once the wordmark beside it
said "Northwind Group", the header showed our mark next to their name — two identities
in one header, and the one it flattered was not theirs.

**Decision.** `OrgInitials`: two letters in the brand colour, the same badge the
sign-in screen already used, now shared. Our mark appears only before the tenant has
loaded, which is the one moment whose product this is has not been established.

**Consequence.** The sign-in screen, the header and the collapsed rail step down the
same three states in the same order. Sharing the badge also fixed it: it took the first
two characters, so "Northwind Group" came out "NO", which reads as a string that ran
out rather than a monogram. It now takes the first letter of each of the first two
words.

---

## 098 — The browser tab is patched, and watched

**Context.** Titles come from Next's `metadata`, evaluated on the server, and in phase 1
the tenant lives in the browser — so the server does not know whose product it is
rendering. The tab said "Settings · CoreLearn" to everybody.

**Decision.** A client component rewrites the known suffix, and keeps a MutationObserver
on `<head>` to put it back.

**Consequence.** Setting it once is a race, and not a theoretical one: on the first load
hydration can write the title _after_ the effect has run, leaving the substitution
undone with nothing to re-render and try again. It passed by hand and failed in the
e2e suite, where everything is faster. The observer is the only version that is not a
race. The substitution is narrow and idempotent — it rewrites the exact suffix the root
template produces, so it cannot double up and cannot loop.

Phase 2 renders the title from the request's tenant and deletes this, along with the
brand script in the layout.

---

## 099 — Three things stay CoreLearn's

**Context.** White-labelling is not the same as disappearing.

**Decision.** The public certificate verification page (093), the `SUPER_ADMIN` role
label — which is vendor staff, not an organisation role — and the settings copy
describing what the fallback mark is. The marketing site is CoreLearn's own and is not
tenanted at all.

**Consequence.** Each one is a place where saying the organisation's name would be
untrue rather than polite.

---

## 100 — The platform's name and the organisation's are two fields

**Context.** 095 used `tenant.name` as the product name and said a separate field was a
decision nobody had asked for. Asked for.

**Decision.** `Tenant.productName`, nullable, falling back to `name`.
`useProductName()` replaces `useOrgName()` and is what every surface that names the
_product_ now reads: the header, the sign-in screen, the browser tab, the welcome
screen, notifications, the failed shell.

**Consequence.** The two are not interchangeable, which is the reason they are separate
rather than an argument against it. `name` is the legal entity and stays on the
certificate and the public verification page — an auditor checking an award against
Companies House will not find "Northwind Academy" there, and a test now says so. A
learner who has only ever been told to go to "the Academy" sees the Academy.

Null rather than a copy of the name, so an organisation that renames itself does not
find its platform still called the old thing. The settings field sends null when it is
blank, and shows the organisation's name as its placeholder, so what "blank" means is
visible without reading the help text.

---

## 101 — The two fields explain themselves on the screen

**Context.** Two name fields next to each other is a question waiting to be asked
wrongly, and the wrong answer ends up printed on a certificate.

**Decision.** "Name" is described as "the organisation itself — shown on certificates
and on the public verification page, where it has to match who you actually are".
"What people call it" is described as "the name in the header, on the sign-in screen
and in the browser tab", with both example names in the sentence.

**Consequence.** An administrator should not have to discover the difference by putting
"Northwind Academy" on a document somebody audits.

---

## 102 — The manifest is served from a route handler, so the link can ask for credentials

**Context.** Installed to a home screen, the manifest's name and colour are what
somebody lives with. A manifest is fetched by the browser itself, outside the page, so
no client component can reach it — and in phase 1 the tenant lives in the browser, so
the server cannot look it up either.

**Decision.** `BrandTheme` writes a cookie; a route handler at
`app/manifest.webmanifest/route.ts` reads it. The `<link rel="manifest">` is written by
hand in the layout with `crossOrigin="use-credentials"`, replacing Next's `manifest.ts`
file convention.

**Consequence.** The convention had to go because of the _link_, not the response.
Next emits it with `crossOrigin` set only when `VERCEL_ENV === 'preview'` — it is a
literal check in `next/dist/lib/metadata/metadata.js` — and a manifest fetched without
credentials carries no cookie, so every organisation would have got ours. The e2e test
fetches the manifest both ways and asserts both answers, because a feature that
silently falls back to the vendor is one that looks finished.

This is the shape phase 2 uses for real, where the tenant comes off the request; the
only line that changes is where the name is looked up. The response is
`private, no-store` and `Vary: Cookie`, because it belongs to whoever asked for it.

---

## 103 — What comes back from the cookie is treated as typed, not as sent

**Context.** The cookie is the one thing in phase 1 the server takes on the browser's
word, and it is not httpOnly, because the client is what writes it.

**Decision.** `readBrandCookie` strips control characters, caps the name at 60
characters, matches the colour against an anchored hex pattern, and falls back to ours
on anything it does not recognise — including malformed JSON.

**Consequence.** The failure mode to avoid is an installed app called anything at all,
in a colour that is not one. The colour is capped well above a hex triple and then
matched whole: trimming to seven characters first turned
`#2f4fb8; background: red` into a colour nobody asked for instead of rejecting it —
safe either way, because the pattern is anchored, but quietly wrong. A test found that,
which is the argument for the tests.

`short_name` is derived rather than stored: a home screen shows about a dozen
characters under an icon, so a long name becomes its first word. An explicit one would
be another field to fill in and keep current, for one label.

---

## 104 — The webapp has unit tests now, for the things underneath the screens

**Context.** `packages/*` have vitest; the app had nothing, and was covered end to end.
That was right while everything in it was a screen.

**Decision.** A node-environment vitest config in `apps/webapp`, no jsdom and no setup
file, matching `src/**/*.test.ts` only.

**Consequence.** Screens stay end-to-end: mounting one in jsdom means mounting the data
layer, the shell and the router to assert what Playwright asserts against the real
thing. What this is for is the handful of pure modules underneath them — cookie
parsing first, where the branches that matter are the ones a browser test cannot reach.

---

## 105 — The whole suite gets a longer clock

_(Superseded in scope by the dark-theme work: what started as one file's
timeout is now the config's, for the reason below.)_

**Context.** "reports has no axe violations" failed twice in a full local run and passed
alone both times. Fourteen of those tests hit fourteen different routes at once, and in
dev each may be the first request that route has ever had.

**Decision.** `test.describe.configure({ timeout: 60_000 })` on that file.

**Consequence.** A queue behind somebody else's first compile is not a finding. A page
that is genuinely broken still fails on the assertion rather than the clock, and CI
already runs one worker with retries.

---

## 106 — Page descriptions lose the name rather than gain the tenant's

**Context.** Three page descriptions still said "CoreLearn": sign in, reset password
and notifications. The cookie from 102 means the server _could_ read the tenant and
write their name instead.

**Decision.** It does not. The three were reworded to name nobody, which is what the
other thirty already did — "Who is on what, and how it got there", "What needs you, and
how it is going". They were the anomalies, not the rule.

**Consequence.** Injecting the tenant's name would make every page dynamically
rendered, and right now thirty-three of them prerender. That is a real cost for text
no screen displays. It would also still be wrong for the case that actually matters:
somebody who has never visited has no cookie, so a link preview of a sign-in page — the
one description a stranger might see — would say "CoreLearn" anyway. Phase 2 resolves
the tenant from the host and gets it right for everyone, including strangers.

The root `title` stays the vendor's for the same reason, and it is now the only default
in the app that does. DocumentTitle rewrites it in the browser the moment the tenant is
known, so nobody using the product sees it; what is left is what the server says to
somebody it cannot identify, and for them it is the truthful answer.

---

## 107 — A test walks the app directory rather than listing it

**Context.** Metadata is the easiest place to reintroduce the vendor's name without
noticing: a static export the server renders, that no screen displays, seen for the
first time in somebody else's link preview.

**Decision.** `metadata.test.ts` walks `src/app` for every `page.tsx`, reads the title
and description out of each, and fails on the product name. `verify` and `dev` are
excluded by route segment, each for a reason written down beside the list.

**Consequence.** A page added next year is covered without anybody remembering the test
exists. It asserts it found more than twenty pages first, so a refactor that moves the
directory fails loudly instead of quietly checking nothing — and it was confirmed by
putting a name back and watching it fail, which is the only way to know a guard guards.

---

## 108 — An uploaded logo is carried as a data URL

**Context.** 091 said a logo had to be an address because phase 1 has no file storage,
and the screen said so rather than implying a file picker was coming. The picker is
now wanted.

**Decision.** `readLogoFile` reads the chosen file into a data URL and it is stored in
the tenant record. `LogoSourceSchema` accepts an address, a path, or a base64 image
data URL.

**Consequence.** A data URL is still a URL, so nothing that renders a logo has to know
which kind it got — the header, the certificate and the preview are untouched. Phase 2
POSTs the bytes to object storage and stores the address it gets back, and the only
function that changes is the one that reads the file. The record always held "where to
find the image", and it still does.

Both ways of setting it stay. An organisation whose logo is on its own CDN wants to
point at it, because then it stays current when they change the file behind it; one
without wants to hand over a file. The old screen offered only the second and asked an
administrator to go and find somewhere to host a PNG first.

---

## 109 — SVG is accepted, and the reason is the `<img>` tag

**Context.** Logos are usually SVG, and an SVG can contain a script.

**Decision.** Accepted, with the reason written next to the list: every place a logo
renders uses `<img>`, and an SVG in an `<img>` is drawn in a restricted mode with no
scripting and no external fetches.

**Consequence.** That guarantee is load-bearing rather than incidental, so it is worth
saying out loud that it ends the moment somebody inlines one instead. The check also
runs on the machine of the person doing the uploading, which means it is a courtesy and
not a defence: a real backend has to sanitise on the way in regardless. Refusing SVG
outright would have been the other defensible answer, at the cost of the format most
logos actually arrive in.

---

## 110 — An uploaded file never goes in the address box

**Context.** One value, two very different things behind it: a short address somebody
typed, or forty thousand characters of base64.

**Decision.** The control shows an address field when the value is an address, and
"A file you uploaded" when it is not. The upload button says "Replace the file" in that
state, and the help text changes with it.

**Consequence.** A data URL in a text input is a field nobody can read, edit or select
out of, and it would make the form look broken at the exact moment it had worked. The
help text moves too, because "or paste an address" while the address box is not on
screen is advice about a control somebody cannot see.

---

## 111 — A second picture for the slots a wordmark cannot fit

**Context.** 110 shipped one logo and capped it to fit the 64px collapsed rail, where
"NORTHWIND GROUP" scaled down is a texture rather than a logo. The gap was written down
as the honest outcome of storing one picture and asking it to work at two sizes.

**Decision.** `Tenant.markUrl`, nullable, preferred by any slot that asks for `square`.
Null falls back to shrinking the full logo, which is what happened before.

**Consequence.** The fallback matters as much as the field: an organisation that has not
supplied a mark is no worse off than yesterday, and one that has gets something drawn
for the size. Neither ever shows our mark, which is the line the whole white-labelling
effort has held.

`LogoField` was parameterised rather than copied — label, description and id in,
one control for both pictures. A second copy would have been a hundred and sixty lines
where the upload, the validation, the two-surface preview and the uploaded-file state
all had to stay in step by hand.

---

## 112 — A mark that is not square is advice, not an error

**Context.** The field exists because a wide picture does not work in a square slot, so
pasting the wide logo into it is the obvious mistake.

**Decision.** The preview measures the loaded image and says so when it is more than a
fifth off square. It does not block the save.

**Consequence.** Letterboxing a wide mark into a square slot is a perfectly ordinary
thing to want, and a rule that refused it would be wrong more often than the mistake it
caught. A fifth is wide enough to let a mark with a little padding through and narrow
enough to catch a wordmark. An SVG with no intrinsic size reports zero, and then there
is nothing to judge and nothing is said.

---

## 113 — Tests hide the dev toolbar rather than click around it

**Context.** The toolbar is pinned bottom-left at `z-50` and sits on top of the admin
sidebar's collapse button. Playwright refuses the click and says so, correctly.

**Decision.** `hideDevToolbar` adds a stylesheet that hides `[data-slot="dev-toolbar"]`.
Hidden, not removed, so a test that wants the toolbar can still find it.

**Consequence.** Forcing the click would have hidden a genuine overlap the next time one
appeared, and an app-level switch would be a product control that exists only for tests.
The overlap itself is real and pre-existing: a developer collapsing that sidebar has to
work around it too. Moving the toolbar is a change to where a deliberate thing lives,
so it is written down here rather than made in passing.

---

## 114 — The dark palette is a second block, not a second stylesheet

**Context.** theme.css has said since M1 that a dark theme would arrive by
"redeclaring the same `:root` block under `[data-theme=\"dark\"]` — nothing in `@theme`
has to change". That was a prediction; this is the test of it.

**Decision.** It held. `[data-theme="dark"]` redeclares only what moves — surfaces,
text, the status colours, the charts, the elevations. The radius scale, the motion
curves and the numbered primary ramp are untouched, because they are the same palette
read at a different brightness rather than a different palette.

**Consequence.** Surfaces climb rather than fall: on a light page a card is lighter
than the page and a sunken area darker, and on a dark one both go up, because "nearer
the viewer" reads as "nearer the light" either way. `color-scheme: dark` is what makes
the scrollbars and the caret dark as well — without it the page is dark and the
furniture is not.

Elevation changes character. A shadow tinted with the foreground is a light shadow,
and a light shadow on a dark surface is a glow, so the dark ones are near-black and
much stronger.

---

## 115 — Which way is "more contrast" is a property of the page

**Context.** `deriveBrandTokens` searched one direction — darker — because there was
one theme and it was light.

**Decision.** The surfaces decide. `awayFrom` compares their luminance to the midpoint
of the WCAG range and returns the direction that gains contrast.

**Consequence.** This was the part that would have failed silently. Asked for a
readable green on a near-black page, the old search walked towards black, found
nothing, and returned the end of the ramp — a token that passes no threshold and
renders as a smudge. The brand tests now run all fourteen awkward colours against both
sets of surfaces, which is 312 assertions rather than 158, and the live app shows the
flip: `#2f4fb8` stays itself as text on white and lifts to `#6583cf` on black.

The soft tint moved with it. An absolute lightness of 0.945 is a pale green on a white
page and a white bar on a black one, so it is now placed a step away from whatever the
page's own lightness is.

---

## 116 — The theme is a preference on the person, resolved in JavaScript

**Context.** A `prefers-color-scheme` media query is simpler and needs no storage.

**Decision.** `UserPreferences.theme` is "system", "light" or "dark", mirrored onto
`<html data-theme>` by a component beside MotionPreference, cached for the pre-paint
script, and re-resolved when the system preference changes.

**Consequence.** A media query cannot be overridden, and somebody whose laptop is dark
but who wants CoreLearn light has to be able to say so. Putting it on the record rather
than in the browser means it follows them to another machine, which is the same
argument "Reduce motion" already won.

"system" is the default, because a person who has told their operating system they want
dark should not have to tell us as well.

---

## 117 — The toaster reads the page, not a theme library

**Context.** `sonner.tsx` came from the shadcn generator calling `useTheme()` from
next-themes. Nothing ever provided one, so it always said "system" and the toast
followed the operating system while the app followed the person.

**Decision.** `useDataTheme` reads the `data-theme` attribute the stylesheet actually
obeys, through `useSyncExternalStore` and a MutationObserver. next-themes is no longer
a dependency of anything and has been removed.

**Consequence.** One source of truth for which palette is on screen. The dependency
existed solely for that one import, so shipping the theme is what made it removable
rather than merely unused.

---

## 118 — The store is checked on the way in, not only on the way out

**Context.** Adding a required `theme` to `UserPreferences` invalidated every persisted
mock store. `loadStore` cast the snapshot rather than parsing it, so the stale data
survived `JSON.parse` intact and only failed at the far end — where a client method
validates on the way out and the app renders "CoreLearn could not load". A refresh does
not clear it, because the refresh restores the same snapshot.

**Decision.** `MockStoreSchema` parses the snapshot on load; a snapshot that no longer
fits is dropped and the seed rebuilt. The schema is typed `ZodType<MockStore>` so adding
a key to the type without the schema is a compile error.

**Consequence.** The cost is one session of mock edits when a contract changes. The
alternative is a tab that cannot be opened at all, which is what this session actually
produced — a ZodError I saw mid-way through M10 and put down to a stale dev server.

---

## 119 — One NestJS app is the gateway, not a gateway plus services

**Context.** The brief for phase 2 asked for an API gateway, with Prisma and one
PostgreSQL database. Those two pull in opposite directions: the point of splitting into
services is that each owns its data, and services sharing a database is the coupling a
split was supposed to remove.

**Decision.** A single NestJS 12 application is the front door. It owns HTTP, auth,
validation, rate limiting and versioning, and delegates to feature modules — courses,
enrolment, assessment — behind that boundary. An edge proxy sits in front of it in phase 3. Asked, and confirmed.

**Consequence.** The gateway shape without the distributed-systems cost: one deployable,
one transaction boundary, one contract for the client. A module can be lifted out later
without the browser noticing, because what it talks to is the gateway either way. If
traffic ever justifies that, the honest version also splits the database.

---

## 120 — Sessions are rows, not tokens

**Context.** The UI already calls `auth.me()` and `auth.logout()`, which is the shape of
a server-held session rather than a self-describing token.

**Decision.** An opaque 256-bit random token in an httpOnly, SameSite cookie; the row
lives in `auth_sessions` with only a SHA-256 of the token stored. Asked, and confirmed.

**Consequence.** Nothing readable by JavaScript, and revocation is a write rather than a
denylist — which a JWT would have needed anyway, and which is most of a session table.
SHA-256 rather than argon2 for the token: it is 256 bits of randomness, so there is
nothing to brute force and no reason to make verification slow. The password, which a
person chose, is the thing that needs argon2id.

---

## 121 — Tenant isolation is a database policy, not a WHERE clause

**Context.** Phase 1 repeatedly deferred this with "phase 2 resolves the tenant from the
host". The isolation model itself was never settled.

**Decision.** `tenant_id` on every table, plus PostgreSQL row-level security. The API
connects as `corelearn_app`, a role that owns nothing and cannot bypass RLS, and sets
`app.tenant_id` per transaction. Asked, and confirmed.

**Consequence.** A forgotten scope is an empty list rather than another customer's data.
Two supporting decisions follow from it. The policies are applied by a loop over every
table that has a `tenant_id` column rather than a hand-written list, because the one
table missing from such a list is the whole breach. And `assertNotPrivileged` refuses to
start the API against a privileged role, because pointing `APP_DATABASE_URL` at the
owner produces no error, no failing test and no log line — only silence where the
isolation used to be.

---

## 122 — Two functions may see across tenants, and they live in the database

**Context.** Two things genuinely cannot know a tenant yet: resolving which organisation
a hostname belongs to, which is the bootstrap for everything else, and verifying a
certificate, which is a public page where the code on the document is all the visitor
has.

**Decision.** Both are `SECURITY DEFINER` functions with a pinned `search_path`, granted
to the app role. `app_verify_certificate` returns exactly the five fields
`CertificateVerification` renders — no user id, no course id, no tenant id.

**Consequence.** The obvious alternative was a second connection as a role that can
bypass RLS, used "only for these cases". That is a rule in a comment, and it is one
careless injection away from being untrue everywhere. This keeps the app role unable to
bypass anything, and makes widening the exception a migration somebody has to write on
purpose.

---

## 123 — The seeder imports the mock rather than reimplementing it

**Context.** `buildSeed()` is a single pure function returning the entire phase 1
dataset, already parsed through the contract schemas. The obvious plan was to port its
1,365 lines to Prisma.

**Decision.** Don't port it — call it. `prisma/seed.ts` imports `buildSeed()` from
`@corelearn/api-client` and writes what it returns.

**Consequence.** The database comes up holding exactly the data every screen was designed
and reviewed against, and the two cannot drift because there is only one of them. It
also means the seeder is type-checked against the same contracts, so a schema change
that the seed no longer fits is a compile error rather than a runtime surprise.

Not everything survives the move. `Unit.isLocked` is not stored, because it depends on
the viewer's own progress and a column could only be right for one person. `UserStreak`
is left empty rather than invented, because the service that derives it arrives with
gamification and a wrong number is worse than a missing one.

---

## 124 — Contracts now ship built JavaScript

**Context.** `@corelearn/contracts` exported `./src/index.ts`. Bundlers are happy with
that; Node is not, and the API runs compiled JavaScript under plain Node.

**Decision.** The package builds to CommonJS in `dist`, with a `dist/package.json`
carrying `{"type":"commonjs"}` so Node reads it correctly despite the package being
`"type": "module"`. Turborepo's `dev`, `lint`, `typecheck` and `test` now depend on
`^build` rather than `^topo`.

**Consequence.** CommonJS rather than ESM for a specific reason: `index.ts` re-exports
its siblings extensionlessly, and Node's ESM resolver rejects that while its CommonJS
resolver does not. The alternatives were rewriting every relative import in the package
or adding a bundler to flatten it. When TypeScript 7 removes node10 resolution the
extensions have to be added anyway, and this override disappears with them.

---

## 125 — The seeder is checked against the runtime it actually has

**Context.** Making the database package CommonJS broke type-checking of its own seeder,
which imports `@corelearn/api-client` — ESM TypeScript source with extensionless
relative imports, unimportable from a CommonJS project under node16 rules.

**Decision.** `prisma/tsconfig.json` is a separate project using bundler resolution, for
the seeder and the Prisma CLI config only. Neither is ever compiled; both are run by
`tsx`, which resolves the way a bundler does.

**Consequence.** Each file is checked against the rules that will actually apply to it.
Worth recording how this surfaced: with node10 resolution the imports failed, everything
downstream degraded to `any`, and `tsc` appeared to pass while checking nothing. I read
that as a clean run because I had checked the exit code of a pipe rather than of `tsc`.
The 614 lint errors were the honest signal.

---

## 126 — NestJS 12 is ESM-only, so the API is an ES module

**Context.** The API was written as CommonJS, matching the rest of the Node-side
packages. It would not compile: `@nestjs/common@12` declares `"type": "module"` with a
single `"./index.js"` export and no CommonJS build at all. A CommonJS project cannot
`require` it.

**Decision.** `apps/api` is `"type": "module"`, built with `module: nodenext`. Relative
imports carry explicit `.js` extensions and `__dirname` is derived from
`import.meta.url`.

**Consequence.** The workspace packages it consumes still ship CommonJS, which works:
Node's ESM-to-CJS interop resolves their named exports, including through the
`__exportStar` calls tsc emits for `export *`. That was verified rather than assumed
before the pivot, because it is the one thing that would have made this plan fail late.

One sharp edge found on the way. `verbatimModuleSyntax` keeps `import { type Request }
from "express"` as `import {} from "express"` — a real module load for a type-only
import. `express` was not a declared dependency, only a transitive one, so the built
server failed at startup with a module-not-found. It is now declared, which is correct
regardless: a package you import from is a package you depend on.

---

## 127 — SUPER_ADMIN gets every permission, unlike the mock

**Context.** `PERMISSIONS_BY_ROLE` in the phase 1 mock listed `SUPER_ADMIN: []` — a
super administrator who could do nothing at all. No persona used that role, so nothing
ever showed it up.

**Decision.** The API grants `manage all`. Faithfully reproducing a bug is not fidelity.

**Consequence.** A test asserts that a super admin holds at least everything an admin
does, which is the test that would have caught it originally.

---

## 128 — CASL earns its place through one conditional rule

**Context.** Sixteen flat permissions do not need an authorization library; a lookup
table would do. Decision 012 committed to CASL without saying what it was for.

**Decision.** The rules are an ability, and `permissionsFor` derives the flat list from
it. The one rule that is not flat — an instructor may edit courses they teach, and only
those — is expressed as a condition on the subject.

**Consequence.** Two readings of one definition. `can("edit", "course")` answers the
subject-level question the UI needs to decide whether an Edit button exists;
`can("edit", asCourse(row))` answers the specific one the API needs before saving.
Without CASL those would be two rule sets that have to be kept in step by hand, which is
exactly how an interface ends up offering actions that fail.

---

## 129 — Guarded by default, public by exception

**Context.** A global guard can be opt-in (`@Auth()` on protected routes) or opt-out
(`@Public()` on the rest).

**Decision.** Opt-out. Every route needs a session unless it says otherwise.

**Consequence.** An endpoint written in a hurry is protected rather than exposed, and
the mistake surfaces as a 401 during development instead of an open door in production.
Four routes are public: sign-in, sign-out, `/auth/me` — which has to be reachable
without a session in order to report that there isn't one — and the invite and reset
flows, which by definition run before there is an account.

---

## 130 — The cursor is opaque, and currently an offset

**Context.** The contract promises `{ items, nextCursor, total }` and says nothing about
what a cursor contains.

**Decision.** Base64url of an offset, treated as hostile on the way back in.

**Consequence.** Offset paging has a real flaw — a row inserted before the current
position shifts everything down and the next page repeats an item. For a catalogue of a
few hundred rows being scrolled for thirty seconds that is a fair trade for one
implementation that works across every sort, including sorting by enrolment count, which
no keyset can express without a materialised column. Because the cursor is opaque,
switching to keyset later changes two functions and no client.

Writing the tests first would not have helped; writing them at all did. `Number.parseInt`
stops at the first character it does not understand, so the first version read "3.5" as
3 and "1e400" as 1 — accepting input that was not an offset and silently believing part
of it. The same class of mistake as the brand-colour truncation in decision 096. The
pattern is now anchored.

---

## 131 — Tests get their own client address rather than their own rate limit

**Context.** The integration tests tripped the five-a-minute sign-in limit, and the
failure landed on whichever test happened to run sixth.

**Decision.** Each request carries a distinct `X-Forwarded-For`. The limiter stays on at
production settings.

**Consequence.** Turning throttling off in tests would have hidden the thing worth
keeping. This instead exercises `trust proxy` as well — and a misconfigured `trust proxy`
is precisely how rate limiting dies quietly in production, with every request bucketed
as the load balancer's address.

---

## 132 — vitest transforms the API with SWC

**Context.** vitest transforms with esbuild, which implements `experimentalDecorators`
but not `emitDecoratorMetadata`. NestJS resolves constructor injection from exactly that
metadata, so a testing module fails to build with "Nest can't resolve dependencies"
naming an argument index — which reads like a wiring mistake and is a missing compiler
feature.

**Decision.** `unplugin-swc` in the API's vitest config.

**Consequence.** Two dev dependencies, and real integration tests against a real
database instead of unit tests against mocks of the thing being tested.

---

## 133 — Known gap: a pg deprecation warning from inside Prisma

**Context.** The API's tests emit `Calling client.query() when the client is already
executing a query is deprecated and will be removed in pg@9.0`.

**Decision.** Recorded, not worked around.

**Consequence.** The stack trace is entirely inside Prisma —
`PgTransaction.performIO` → `pg`, with no application frame — so it is
`@prisma/adapter-pg@7.10.0` pipelining within a transaction batch rather than anything
this codebase does. It is functionally correct today and the tenant isolation it sits
underneath is proven by fourteen tests against the running database. It will need
attention when pg 9 arrives, and the fix will be Prisma's.

---

## 134 — `completed: true` is not taken on faith

**Context.** The first version of `POST /progress/complete` wrote whatever the client
said. Marking a unit complete was a claim the API accepted.

**Decision.** A unit's `completionCriteria` is enforced. `PASSED_QUIZ` needs a passing
attempt, `SUBMITTED` needs a submission, and `WATCH_PERCENT` needs the recorded position
to have reached that share of the media's duration. `REACHED_END` and `MANUAL` are still
taken on trust, because reading a page has nothing a server can check and pretending
otherwise would only invent a signal for the client to fake.

**Consequence.** Found by driving the API by hand rather than by reasoning about it: a
learner could POST `completed: true` for every unit of a course, finish it, collect the
points and be issued a certificate having taken no quiz and submitted no work. I did
exactly that to the seeded dataset while testing the happy path, and the tell was a
course sitting at "100%, In progress" — which turned out to be two bugs wearing one coat.

The position check takes the larger of the stored position and the one being reported,
because a player scrubbed backwards reports a smaller number, and rewinding to re-watch
something is not undoing having watched it.

---

## 135 — 100% is reserved for finished

**Context.** The second half of the same symptom. Every unit of a course can be complete
while the course is not, because `ALL_UNITS_AND_PASS_QUIZZES` also wants a passing
attempt — and the percentage, computed from units, read 100.

**Decision.** The rollup caps the figure at 99 unless the course is genuinely complete.

**Consequence.** A full bar beside "In progress" tells a learner nothing about what is
left and teaches them not to trust the number. The floor at the other end is the same
idea: a learner who has started something never sees 0%.

---

## 136 — The streak is derived, and the seeded data cannot sustain one

**Context.** Phase 1's mock invented both halves of the achievements screen. The streak
came from a hash of the user id — `2 + (seed % 7)` weeks with a fixed eight-week history
— and "minutes done this week" was the number of points events in the last seven days
times fifteen. Neither had anything to do with what the learner had done.

**Decision.** Both derive from unit completions. A week's minutes are the estimates on
the units finished in it; the streak is the run of consecutive weeks that met the
organisation's weekly goal. The current week is deliberately excluded from the run,
because counting a week still in progress makes the number fall by one when it turns over.

**Consequence.** The numbers now move when somebody learns something, which is the entire
point of showing them. The cost is visible immediately: the seeded dataset contains 6–19
minutes a week against Northwind's 90-minute goal, so the demo learner's streak is
honestly zero and the ribbon shows six missed weeks. The feature is right and the sample
data is thin — either the seed needs more spread-out completions, or the demo
organisation's goal is set higher than its demo learners study.

"Met the goal" rather than "did anything at all", because the ribbon's own vocabulary is
met/missed/frozen, and a streak that ignored the goal would be a streak of trivial effort.

`freezeAvailable` is reported true and no week is ever `frozen`: a freeze is something a
person spends, and there is nowhere in the product to spend one. Both states stay in the
contract because the feature is real, just not built.

---

## 137 — Returning null must send `null`, not nothing

**Context.** `GET /enrollments/course/:slug` answers `EnrolledCourse | null`, and null is
a normal state — it is how the course page decides between Continue and Enrol. It was
answering `200 OK` with a zero-byte body.

**Decision.** A global interceptor maps a null result to an object whose `toJSON` returns
null, which Nest then serialises properly. A 204 handler is left alone.

**Consequence.** Nest's response controller checks `isNil(result)` and calls
`response.send()` rather than `response.json()`, so a client doing `await
response.json()` fails on a syntax error instead of reading a null — and the course page
breaks for exactly the learners who are not enrolled yet. Fixing it globally rather than
at the two endpoints that return null today means the next nullable endpoint is already
right.

---

## 138 — Raw SQL cannot be run through the scoped client, by type

**Context.** `forTenant` intercepts model operations. It does not intercept `$queryRaw`,
so a raw statement on a scoped client runs with no `app.tenant_id` at all.

**Decision.** `TenantClient` omits `$queryRaw`, `$executeRaw`, their unsafe variants and
`$transaction`. Raw SQL goes through `withTenantTransaction`, where the tenant is set on
the connection that will run it.

**Consequence.** Verified before it was relied on: the same question asked through a
model returned forty rows and through a raw query returned zero. It does not leak — the
policy matches nothing, which is the fail-closed behaviour working — but silently
returning nothing is harder to debug than an error, and at the call site it reads as
though it should work. The weekly-activity rollup in decision 136 is the first thing that
needed raw SQL, which is how this surfaced.

---

## 139 — Marking is all-or-nothing per question

**Context.** `QuestionResult.pointsAwarded` is a number, so partial credit was
expressible.

**Decision.** A question is worth its points or nothing. Set equality for multiple
choice, every pair for a matching question, the exact sequence for an ordering one.

**Consequence.** Part marks for a multiple-choice answer that got two of three right
sound generous and are impossible to explain to the person who got two of three wrong.
Two cheats are closed by the same rule: selecting every option, and sending the same
option twice to make up the count.

A written answer is the exception, and it is not partial credit — it is a person
deciding. While one is outstanding the attempt cannot pass at any score, because passing
somebody and then un-passing them when the answer is read is worse than making them wait.

---

## 140 — The learner's copy of a quiz is shuffled, not just stripped

**Context.** Removing the answer key from `QuizForLearner` is the obvious half.

**Decision.** Ordering items and matching pairs are shuffled before they are sent, with a
generator seeded by learner and quiz.

**Consequence.** An ORDERING question stores its items in the correct sequence, so sending
them as stored hands the answer to anyone who opens the network tab — the key was
stripped and the answer went out anyway. Seeded rather than random, so a page that
refetches does not rearrange itself underneath somebody halfway through dragging an item.

`checkAnswer` is refused on a quiz that gives feedback only at the end, for the matching
reason: otherwise it is an oracle that names the right option before any answer has been
committed.

---

## 141 — Write-path tests build their own organisation

**Context.** These tests complete units, pass quizzes and award points. Run against the
seeded Northwind data, each one would depend on what the last did to it — and on nobody
having clicked around in the browser first.

**Decision.** `buildLearningFixture` creates a tenant with one course shaped to exercise
the rules: a unit of each checkable completion criterion, and a completion rule that
needs the quiz passed as well as the units finished.

**Consequence.** Deterministic, and it forced the fixture to be honest about what the
rules are. It also means the read-path tests can keep using the seeded data, which is
what they should be testing against.

---

## 142 — The CASL ability finally does something a list could not

**Context.** Decision 128 said the point of an ability over a lookup table was the one
conditional rule — an instructor may edit courses they teach — and that nothing yet
used it.

**Decision.** Every authoring mutation goes through `assertCanEdit`, which builds the
ability from the caller's role and asks it about the actual course.

**Consequence.** The flat list and the object check now disagree in exactly the way they
should: an instructor holds `course:edit`, so the UI draws them an Edit button on every
course, and the API refuses the ones they do not teach. An administrator passes both.
The role is carried on the session context rather than looked up per request, because it
was already read to build the permission list.

---

## 143 — A new course is a draft that is assigned-only

**Context.** Creating a course failed outright: `CourseSchema.summary` is `min(1)`, so
the empty string the API wrote could not be parsed back out.

**Decision.** A new course gets the placeholder summary phase 1's mock used — "Add a
summary so people know what this covers." — and starts `DRAFT` and `ASSIGNED_ONLY`. The
`NO_SUMMARY` publish issue looks for that exact string rather than for emptiness.

**Consequence.** The contract and the publish checklist appeared to contradict each other
— one says a summary is mandatory, the other has an issue code for not having one — and
the placeholder is what resolves it: the shape is always valid, and "not written yet" is
a state the checklist can still name. The same pattern as placeholder unit content,
which is checked the same way.

---

## 144 — Reordering clears to negative positions first

**Context.** `@@unique([sectionId, order])` means writing new positions directly collides
the moment two units swap — the first update lands on a number the second still holds.

**Decision.** Two passes. Everything moves to `-(index + 1)` first, then to its real
position.

**Consequence.** Negative numbers are outside the range anything else uses, so the two
passes never meet. Gaps are closed after every delete for the same reason: a section
numbered 0, 2 is a section where a later reorder to 0, 1 collides. Both are invisible
until somebody drags two things past each other, which is the first thing anybody does.

---

## 145 — A question with unmarked answers cannot be deleted

**Context.** Saving a quiz replaces its questions wholesale. Attempts store their answers
and results as jsonb documents with no foreign key, so removing a question does not fail
— it drops that answer out of the marking queue and leaves the attempt `awaitingMarking`
for ever, unmarkable and unpassable.

**Decision.** The save is refused, naming the marking queue.

**Consequence.** Blunt, and it blocks an author behind somebody else's marking backlog.
Still the better of the two: the alternative strands a learner's attempt in a state
nothing can get it out of. Questions are recreated with the ids the builder sent, so a
question that was only reordered keeps the id that past results refer to.

---

## 146 — Handing work in completes the unit, like passing a quiz does

**Context.** A unit whose rule is `SUBMITTED` is finished by submitting. The client could
call `/progress/complete` afterwards.

**Decision.** The submission completes it, inside the same transaction.

**Consequence.** Same reasoning as a quiz pass completing its unit: the alternative is a
second request, and second requests get lost — leaving a learner who handed work in on a
course that does not think they did.

A submission is a conversation rather than a row. Sending it back records a `RETURNED`
event and clears the grade, because the grade described the version that was marked and
this is a different one. Re-sending after a grade is refused: at that point the
conversation is closed and reopening it is the instructor's decision.

---

## 147 — Deactivating somebody ends their sessions now

**Context.** Marking the row is the obvious half.

**Decision.** Every live session is revoked in the same transaction, and the last active
administrator cannot be deactivated at all.

**Consequence.** Without the revocation, somebody deactivated on Friday works through
Monday — which is precisely what the button exists to prevent. The last-administrator
guard is the other direction: an organisation that deactivates its way out of its own
settings gets back in through a support ticket and a database query.

---

## 148 — Inviting skips bad addresses rather than rejecting the list

**Context.** `InviteUsersRequest.emails` is `z.array(z.string())` — deliberately not
validated as addresses, because the screen is a textarea somebody pastes a column into.

**Decision.** Each address is validated here; the invalid ones are dropped and the
response says how many actually went.

**Consequence.** One typo in a list of forty does not lose the other thirty-nine. Each
invitation also creates an `INVITED` user row, which is how somebody appears in the user
list before they accept — without it an administrator invites forty people and the
screen shows no change at all. Those rows have no password hash, and the sign-in path
already refuses an account that has none.

---

## 149 — `mySubmission` distinguishes "nothing yet" from "no such assignment"

**Context.** It returned null for both, which surfaced while debugging a test that was
passing an id from the wrong tenant.

**Decision.** A missing assignment is a 404. Null means only that nothing has been sent
in.

**Consequence.** Otherwise a typo in a URL looks exactly like an empty submission, and
the screen cheerfully offers a form that 404s when it is used. The same distinction as
`forCourse`, which returns null for "not enrolled" and 404 for "no such course".

Worth recording how it surfaced: the test read a fixture id through the _owner_ client
without a tenant filter, and picked up a seeded Northwind assignment. The owner client
sees every organisation — that is why the application never uses it — and a test that
borrows it has to do by hand what row-level security does everywhere else.

---

## 150 — A certificate is withdrawn, not deleted

**Context.** `certificates.revoke` returns void and the contract says a revoked
certificate stops verifying. `Certificate` has no field for it, so the obvious reading
was "delete the row".

**Decision.** A `revoked_at` column, a partial index on the live ones, and
`app_verify_certificate` rewritten to exclude them.

**Consequence.** The fact that a certificate was issued and later withdrawn is precisely
what somebody asks about afterwards, and a deleted row cannot answer. The contract does
not carry the field because a revoked certificate simply stops appearing — like
`passwordHash`, it is server state rather than something the client needs.

Verification reports a revoked code as `NOT_FOUND` rather than as revoked. The public
page has three answers, and somebody checking a candidate's claim does not need to be
told which kind of nothing they found.

---

## 151 — Everything this API returns is JSON, including the things Nest would not send as JSON

**Context.** Decision 137 fixed an endpoint that returned `null` as a zero-byte body.
The same crack had a second endpoint in it: `unread-count` returns a number, and Nest
sends a primitive through `response.send()`, which Express types as `text/html`.

**Decision.** The interceptor now wraps any primitive or null result, not just null. A
204 is still left alone.

**Consequence.** `Content-Type: text/html` for a JSON number is the kind of thing that
works until a client checks the header, and then fails somewhere far from the cause.
Generalising rather than patching the one endpoint means the next scalar-returning route
is already right.

---

## 152 — The setup checklist counts what was actually done, not one way of doing it

**Context.** "Enrol a group on something" was measured by counting auto-enrolment rules.
The seeded organisation has ninety-seven group-sourced enrolments and no rules at all,
so a fully set-up demo was being told to try the thing it had already done.

**Decision.** Done when there are enrolments with source `GROUP`, or auto-enrol rules of
either kind.

**Consequence.** Found by looking at the response rather than by reasoning about it: the
checklist is exactly the sort of thing that is never wrong in a way tests notice, because
nothing breaks — it just nags an administrator about a task they finished last year.

---

## 153 — A path step's status is per person

**Context.** `PathDetail.steps` carries a status of COMPLETED, CURRENT, AVAILABLE or
LOCKED.

**Decision.** Computed per request from the viewer's enrolments: the current step is the
first unfinished one, and later steps are LOCKED only when the path enforces order.

**Consequence.** Two learners looking at the same path see different steps unlocked,
which is why this cannot be part of `LearningPath` and why a cached response would be
wrong for one of them. A step whose course has since been removed is dropped rather than
rendered as a hole, and a step nobody is enrolled on reports the course's own estimate
rather than zero — "0 minutes left" on something untouched reads as "nothing to do".

---

## 154 — Notes and notifications are scoped by identity, not by role

**Context.** Both belong to one person, and row-level security has nothing to say about
one colleague and the next.

**Decision.** Every method filters on the caller, and the ones that take an id check
ownership explicitly. No permission is required for any of them.

**Consequence.** There is no role that makes somebody else's notes or inbox your
business, so a permission would have been the wrong tool — it would have implied one
exists. `markRead` filters on the user in the `where` clause rather than updating by id,
so another person's notification matches nothing instead of the write succeeding on a row
that was not theirs.

---

## 155 — The interface is complete, and the apps still run on the mock

**Context.** With this milestone every one of the 92 methods on `ApiClient` has an
endpoint behind it: 18 resource groups, 93 routes including health.

**Decision.** Recorded as a milestone, not acted on. The apps continue to use
`MockApiClient` until an `HttpApiClient` is written and the provider swapped.

**Consequence.** That swap is the next piece of work and it is deliberately separate:
the contracts have been the boundary all along, so it is a provider change rather than a
rewrite — but it is also the first moment the browser talks to Postgres, and it deserves
its own milestone rather than being tacked onto this one.

---

## 156 — The swap is an environment variable

**Context.** `ApiClientProvider` has taken an optional `client` since M2, on the promise
that phase 2 would pass one and nothing else would change.

**Decision.** `NEXT_PUBLIC_API_URL` decides. Set, the app builds an `HttpApiClient`;
unset, it falls back to `MockApiClient`.

**Consequence.** The promise held: one file changed in the app, and it is the file whose
comment said it would be. Keeping the mock as the fallback is not sentiment — it is what
lets every screen stay reviewable on a laptop with no Docker and no database, which is
how all of them were designed and how the e2e suite still runs by default.

---

## 157 — The HTTP client parses every response

**Context.** The API already validates everything on the way out, so validating again in
the browser is belt over a belt.

**Decision.** Do it anyway.

**Consequence.** It is what makes a mismatch between the API and the contracts surface at
the boundary, with the field named, rather than three components later as a blank space.
The cost is a zod parse per response, which for a page of forty rows is nothing next to
the request that fetched them.

It earned its place immediately. Two endpoints that passed every server-side test were
wrong on the wire — one answering `200` with a zero-byte body for a null, another
`Content-Type: text/html` for a number — and both were found by this rather than by a
user.

---

## 158 — The dev toolbar only exists when there is a mock to configure

**Context.** `ApiClientProvider` created a `MockConfigStore` unconditionally, and the
toolbar renders when it finds one.

**Decision.** The store is created only when no client was supplied, so `useMockConfig()`
returns null against the real API.

**Consequence.** Against the API the toolbar was still there, offering a persona switcher
that changed nothing and a latency slider with nothing to slow down. A control that does
not do what it says is worse than no control. The sign-in screen's "any password works"
note is now conditional for the same reason — it went on saying that after it stopped
being true.

---

## 159 — The tenant is readable without a session

**Context.** `GET /settings` was behind the guard, and the sign-in page showed CoreLearn's
name and CoreLearn's mark to somebody arriving at their employer's learning platform.

**Decision.** Public.

**Consequence.** The white-labelling was failing at precisely the screen where it matters
most, and nobody would have noticed until a customer did. Nothing in `Tenant` is a
secret: the name, logo and colour are on every page the organisation shows the public,
and the five settings are its own preferences about goals and leaderboards. The tenant is
resolved from the hostname, so this tells a caller only what the address they typed
already told them.

---

## 160 — Seven screens were asking for more than the contract allows

**Context.** `CursorParams.limit` is capped at 100. Seven admin screens asked for 200 —
the "load everything for a picker" pattern — and the mock never validated params, so it
worked for a year.

**Decision.** Clamped to 100, which is what the contract says.

**Consequence.** The pickers now truncate at a hundred rather than two hundred, which is
a cliff either way — raising the cap would only move it. The real fix is a picker that
searches on the server instead of loading everybody, and that is worth doing before a
customer with more than a hundred staff arrives. Recorded as a known gap rather than
papered over by editing the contract to match the code.

---

## 161 — The same e2e suite runs against both backends

**Context.** The specs were written against the mock, with a persona picked by writing
to sessionStorage.

**Decision.** `E2E_TARGET=api` runs the identical specs against the real API. `signInAs`
becomes a real sign-in; `freshData` becomes a database re-seed. The default stays the
mock.

**Consequence.** 52 tests pass against the mock and 44 against the API — the same
assertions, two implementations of one interface. That is the contracts-first bet being
settled rather than asserted.

The API run is serial and re-seeds before every test, which costs three seconds each.
That is not overhead to optimise away: the branding specs change the organisation's brand
colour, and without a reset they pass alone and fail in a suite.

Persona emails come from `buildSeed()` rather than being written down, because they come
from faker and hard-coding them would break silently the first time the seed moved — as
a broken sign-in rather than a stale fixture.

---

## 162 — Three e2e tests were wrong in ways the mock hid

**Context.** Running the suite against the API failed three tests. None of them was an
API bug.

**Decision.** Fixed the tests, not the product.

**Consequence.** Each failure was a locator that had always been ambiguous and had always
happened to resolve the way the author meant:

A learner locator matched `/continue|start/i` across the whole page. With the streak now
honestly zero, the header carries a "Start a streak" link that comes first in the DOM, so
the test went to /achievements. Scoped to `main`.

The enrolment wizard's commit button reads "Enrol" until a preview returns and "Enrol 3"
after, so a locator insisting on `/^enrol \d+$/` resolved to nothing in between and every
assertion against it failed for the wrong reason.

The same test then read a person's name from the row's first `<span>`, which came back
empty — so it found somebody, enrolled them, and then searched the table for "". It now
reads the row's first line, which does not care which element the name landed in.

Worth recording how long the second and third took: I changed the locator three times on
reasoning before instrumenting the loop, and the instrumentation found it in one run.

---

## 163 — CI runs on pull requests and on main, not on every push

**Context.** The obvious trigger is `on: push`, and it is wrong in a way that costs
money: with `pull_request` as well, every commit on a branch with an open PR is checked
twice.

**Decision.** `push` restricted to `main`, plus `pull_request`. A branch with no PR open
is not checked.

**Consequence.** Work in progress is somebody's own business until they ask for it to be
merged, and `main` is checked because that is what an environment gets built from. Two
in-flight runs on the same branch cancel the older one; on `main` they do not, because
there every commit deserves its own answer rather than inheriting the next one's.

---

## 164 — The database in CI comes from the repo's compose file

**Context.** The normal way to get Postgres in GitHub Actions is a `services:` block.

**Decision.** `docker compose up` on the repo's own `docker-compose.yml` instead.

**Consequence.** The whole point of that file is that there are two roles — an owner that
runs migrations and an unprivileged one the API connects as — because a role that owns
its tables reads straight past their row-level security policies. Those roles are created
by an init script mounted from the repo, which a `services:` container cannot see: it
starts before the checkout.

Restating them in workflow YAML would put a security property in two places and let CI
pass against a database shaped differently from every developer's. The version that
matters would be the one nobody tests. This way CI exercises the compose file too, and
the run prints `rolbypassrls` for both roles, because when an isolation test fails that is
the first thing anybody wants to know.

---

## 165 — The lint-and-test job has a database as well

**Context.** It would be tidier if only the end-to-end job needed Docker.

**Decision.** `pnpm test` gets a database, because nine of the API's test files need one.

**Consequence.** Those files check that a tenant is resolved from a hostname, that a
policy hides another tenant's rows, that a signed cookie round-trips. Those are properties
of the wiring and of PostgreSQL; a test double would only assert that the double behaves.
They were written to fail rather than skip without a database, which is the right choice —
a security test that passes because it did not run is a green tick next to a claim nobody
checked — and it means the job that runs them has to provide one.

The alternative was splitting `pnpm test` by filter so the database-free packages run
separately. That buys about forty seconds and costs a filter that silently stops matching
the day somebody adds a package.

---

## 166 — Playwright starts the API, the way it already starts the apps

**Context.** The API run assumed an API was already listening, which is true for a
developer with `pnpm dev` up and false everywhere else.

**Decision.** A third `webServer` entry, conditional on the API target, waiting on
`/health`.

**Consequence.** CI would otherwise have needed a shell step racing a health check, which
is the job Playwright already does for the two Next servers. `reuseExistingServer` keeps
the developer's running API; CI starts its own from `dist`, so it tests the build the
pipeline produced rather than compiling the same source a second time. `/health` is the
right thing to wait on precisely because it does not touch the database — it answers as
soon as the process is listening.

Its stdout is ignored, which is the default and worth spelling out because the obvious
choice is wrong: the API logs every request as a line of JSON carrying its full headers,
and piping that put several megabytes around 44 tests and buried the assertion that
failed. Nothing is lost, because a failure to start is a thrown error and Playwright pipes
stderr regardless.

---

## 167 — Formatting is a gate, and it had been drifting for four milestones

**Context.** `pnpm format:check` existed and nothing ran it.

**Decision.** It runs first in CI.

**Consequence.** It was red on **38 files** when this milestone turned it on — most of
`apps/api`, written across M12–M14, plus `docker-compose.yml`, `pnpm-workspace.yaml`, and
one of the HTTP client files from M15. `pnpm lint` had been green throughout, because
ESLint does not check formatting and never claimed to.

That is the argument for CI in one line: a check nobody runs is not a check. It goes first
because it is the cheapest to fix and the least interesting to read a diff of.

The glob gained `yml` and `yaml` at the same time, since this milestone is the one that
adds YAML worth keeping tidy.

---

## 168 — A `.prettierignore`, because the lockfile is not Prettier's

**Context.** Adding `yaml` to the format glob swept up `pnpm-lock.yaml`.

**Decision.** An explicit ignore list: the lockfile, build output, Playwright's reports,
and `next-env.d.ts`.

**Consequence.** pnpm rewrites the lockfile on every install, so formatting it would mean
a lockfile diff every time anybody adds a dependency — for no reading benefit, because
nobody reads a lockfile. The rest are generated by tools that say so, one of them in a
comment at the top of the file.

---

## 169 — The first CI run failed, and both failures were real

**Context.** All three jobs went red on the first run. The temptation with a new pipeline
is to assume the pipeline is wrong.

**Decision.** Neither failure was CI's. Both were ordering bugs in the repo that every
developer's machine had been hiding.

**Consequence.** The first: `prisma generate` loads `prisma.config.ts`, which requires
`DATABASE_URL` to resolve — so the database package cannot generate its client without a
`.env`, and everything builds through that package. A fresh clone following the README's
`pnpm install && pnpm dev` therefore **fails**, and had been failing since M11. Confirmed
by moving `.env` aside and watching it break. The README now says to copy the example
first, and the setup action does the same thing for the same reason.

The second: `pnpm db:seed` imports `buildSeed()` from `@corelearn/api-client`, which
reaches `@corelearn/contracts` through its `exports`, which point at `dist`. Seeding a
clean checkout dies with a module-not-found on a path nobody wrote down. So a build has to
precede the database, in every job that has one.

Both are invisible on any machine where `dist` and `.env` already exist, which is every
machine that has ever run the project once. That is the case for CI stated more precisely
than "a check nobody runs is not a check": the value is not only that it runs the checks,
it is that it runs them **on a computer with no history**.

Recorded rather than quietly fixed, because the instinct when a new pipeline goes red is
to relax the pipeline, and the log said plainly that the pipeline was right.

**Also noticed, not fixed.** `turbo run e2e` builds `@corelearn/database` although
nothing in the end-to-end suite's dependency graph needs it: turbo carries the `^build`
of task nodes belonging to packages that have no `e2e` script at all. It costs a `prisma
generate` in a job with no database. A `--filter` would remove it and would also stop
matching the day a second package gains an `e2e` script, so it stays as it is.

---

## 170 — The database package's build is not cached

**Context.** The third CI run failed on a commit that changed one Markdown file, which is
the shape of a flaky pipeline. It was not flaky.

`@corelearn/database#build` is `prisma generate && tsc`. Its declared outputs are `dist/**`.
But `prisma generate` writes the client to
`node_modules/.pnpm/@prisma+client@…/node_modules/.prisma/client` — deep inside pnpm's
virtual store, outside the package, and unreachable by any package-relative `outputs` glob.

So a cache **hit** restored `dist/` and skipped the generate, leaving the client absent.
It surfaced as `Cannot find module '.prisma/client/default'` from the seeder, several steps
after the cause and nowhere near it. The first run passed only because its cache was empty.

**Decision.** `"@corelearn/database#build": { "cache": false }`.

**Consequence.** A task whose outputs cannot be declared must not be cached. It costs a few
seconds per run and it is the only version of this that is correct. Reproduced locally by
deleting the generated client and confirming that the build now regenerates it — `cache
bypass, force executing` — rather than reasoning about it from the CI log.

Worth naming what nearly happened instead: the failure looked like CI being unreliable, on
a docs-only commit, and the reflex would have been a re-run. A re-run would have gone green,
because the third run's cache was written by the second. The bug would then have been a
coin-flip on every build, including a developer's, and the next person to see it would have
had no reason to connect it to a cache.

**The real fix is Prisma's own, and is deliberately not done here.** `prisma-client-js` is
deprecated in Prisma 7 in favour of `prisma-client`, which **requires** an explicit output
path and does no magic generation into `node_modules` — precisely so that build tools can
see it. Migrating generators changes how the client is imported across the API, the seeder
and the tests, so it is a change of its own rather than a line in a build config smuggled
into the milestone that is meant to make green mean something.

---

## 171 — Author-written HTML is cleaned by the API before it is stored

**Context.** Lesson text and course descriptions are stored as HTML and rendered with
`dangerouslySetInnerHTML`. 079 noted that Tiptap only emits nodes in its schema, and that
this was "not a substitute for sanitising on the server in phase 2". Phase 2 arrived in
M12–M14 and the server still stored whatever it was sent.

That mattered more than it sounds. An instructor may edit their own courses (128, 142),
and nothing obliges them to do it through the editor: one `PATCH` with
`<img src=x onerror=…>` stores script that then runs in the browser of every learner and
every administrator who opens the lesson — with that person's session, against an API
that accepts their cookie from the app's origin. An instructor could have had an admin
promote them.

**Decision.** `sanitizeRichText` in `apps/api/src/common/rich-text.ts`, applied where the
two fields are written: `AuthoringService.update` (the description) and `updateUnit`
(TEXT content). DOMPurify on jsdom, with an allowlist that is exactly what StarterKit
writes — paragraphs, headings, the inline marks, lists, quotes, code, rules and links — and
no `class`, `style` or `data-*`. A link that opens a new tab has its `rel` forced to
`noopener noreferrer nofollow`.

- **DOMPurify rather than a tokenizer-based cleaner** (sanitize-html and its kind),
  because the output is parsed again by a browser and the bug that matters is the cleaner
  and the browser disagreeing about what a string means. jsdom parses to the spec.
- **jsdom at its latest version, pinned beside DOMPurify** rather than with the test
  tooling, because DOMPurify's README says older jsdom mis-parses in ways that produce XSS
  from clean output. The catalog moved 30.1.0 → 30.1.3 for both.
- **The allowlist is "what the editor can produce", not "safe HTML".** An `<img>` is
  safe; the editor cannot make one, so a lesson containing one was not written in it.
- **No `class` or `style`** even though neither runs script: both let a lesson dress up
  as the interface around it, and a fake "Your session has ended" banner in the app's own
  colours is a phishing page on our domain.

**Consequence.** A lesson that cleans down to nothing — it was only an attack — is
refused with a 422 on `content.html` rather than stored, because an empty `html` breaks
the contract on the way back out and would take the course outline with it.

Cleaned on write, not on read: the row is then the truth, and every reader is safe
without having to remember. **There is no backfill**, because nothing has been deployed
and the only stored content is the seed, which is the mock's own and passes the cleaner
unchanged (tested).

**The mock does not clean.** It is not a boundary — its data never leaves the tab — and
putting a sanitiser in the browser bundle to protect a sessionStorage store from its own
author buys nothing. The API integration tests cover the behaviour instead.

---

## 172 — A URL in a contract is http or https

**Context.** `UrlSchema` was `z.url()`, which accepts anything the WHATWG parser does —
`javascript:alert(1)`, `data:text/html,…`, `vbscript:`. Found while checking where
author-supplied values reach the page: every `UrlSchema` field ends up in an `src` — an
embed's iframe, the video player, a cover image, an avatar.

**Decision.** `z.url({ protocol: /^https?$/ })`. `AssetPathSchema` and `LogoSourceSchema`
already pinned their schemes and are unchanged.

**Consequence.** One line, in the package both backends validate against, so the mock,
the API and the HTTP client all refuse the same addresses. Every seeded URL is https. React
19 already blocks `javascript:` in `src`, but a framework's guard is a reason the attack
fails, not a reason to accept the input.

---

## 173 — A nonce-based Content-Security-Policy, and every page renders per request

**Context.** 171 closes the hole on the way in. A CSP is the second line: if a payload
ever got past the cleaner, the browser should refuse to run it.

The only kind of CSP that does that is one without `'unsafe-inline'` for scripts — the
attack _is_ inline script. Next's own bootstrap is inline, so the choice is nonces or
hashes. Hashes mean `experimental.sri`, which covers script files but not the per-page
inline flight data, and is experimental. Nonces mean, per Next's own documentation, that
**every page must render per request**: a nonce is minted per request and a prerendered
page was rendered before there was one.

**Decision.** Nonces. `proxy.ts` mints one per request and sets the policy on the request
(Next reads the nonce from it while rendering) and the response. The root layout reads
`x-nonce` for the one inline script that is ours, the brand paint, which also makes the
whole tree dynamic.

```
script-src 'self' 'nonce-…' 'strict-dynamic'   (+ 'unsafe-eval' in development)
style-src 'self' 'unsafe-inline'
img-src 'self' data: blob: https:     media-src 'self' blob: https:
connect-src 'self' <API origin> https:  frame-src https:   worker-src 'self' blob:
object-src 'none'  base-uri 'none'  form-action 'self'  frame-ancestors 'none'
upgrade-insecure-requests                       (production only)
```

**Consequence.** This **reverses the premise of 106**, which kept thirty-three pages
prerendered by not putting the tenant in their descriptions. They now render per
request regardless. For an authenticated app whose screens fetch their data client-side,
the server render is a thin shell and the cost is small — and phase 2's own plan, the
tenant's name and colours rendered from the request's host (098, 088), needs per-request
rendering anyway. 106's test still holds the descriptions vendor-neutral, which is still
right for the link-preview reason it gives.

The looser directives, and why each is loose today:

- **`style-src 'unsafe-inline'`.** A style nonce would be stricter, but React writes
  `style` attributes into server HTML, and the toaster and the media player inject
  `<style>` elements at runtime where no nonce can reach. Styles cannot run script, and
  171 strips `style` and `class` from stored content.
- **`https:` on images, media, frames and connections.** An author can point a cover, a
  video or an embed anywhere, and the HLS player fetches segments from wherever the
  manifest lives. These narrow to known hosts when object storage and a video provider
  arrive.
- **`worker-src` is named** because under `'strict-dynamic'` a worker falling back to
  `script-src` finds `'self'` ignored. The PDF viewer's worker is a file of ours; the HLS
  player's is a blob.
- **`'unsafe-eval'` only in development**, where React rebuilds server error stacks with
  `eval`. **`upgrade-insecure-requests` only in production**, because in development the
  API is `http://localhost:4000` and upgrading it points at a port with no TLS.

**The marketing site gets no CSP.** It renders no user content, is fully static, and a
nonce would make it dynamic for nothing.

---

## 174 — `proxy.ts` sends somebody with no session cookie to sign in, against the API only

**Context.** 012 and 033 deferred this to phase 2: an optimistic redirect for UX, not a
security boundary. Without it a signed-out visitor to `/admin` gets a shell that loads,
fails, and then tells them to sign in.

**Decision.** In the same proxy as 173. No `corelearn.sid` cookie, a page that is not
public, and a real API configured → redirect to `/login?next=<where they were going>`.
The sign-in form sends them there afterwards, and "Your session has ended" carries the
same return path for the expired-cookie case the proxy cannot see.

- **Presence, not validity.** The proxy cannot check the signature and does not try; the
  API refuses an invalid session whatever the proxy did. 012 still stands.
- **Never on the mock**, where there is no cookie — the dev toolbar's persona is the
  session — and redirecting on its absence would lock every reviewer out.
- **The cookie's name moved into `@corelearn/contracts`** as `SESSION_COOKIE`. The API
  sets it and the proxy looks for it, and if the two ever disagreed nothing would fail
  loudly: everybody would just be bounced to sign-in forever.
- **`next` is resolved the way a browser would and compared by origin.**
  `//evil.example` and `/\evil.example` are paths to a string-matcher and other sites to a
  browser, and a sign-in page that forwards anywhere is an open redirect — real sign-in,
  then a fake page.

**Consequence.** **A deployment requirement, written into `.env.example`:** wherever the
API and the webapp are on different hosts, `SESSION_COOKIE_DOMAIN` must cover both. A
host-only cookie on the API's host is invisible to the webapp's, so everybody would sign
in successfully and be redirected straight back to the sign-in page.

The proxy's tests use `unstable_doesMiddlewareMatch`. Next's online docs call it
`unstable_doesProxyMatch`; the installed 16.3.5 exports only the old name.

---

## 175 — The end-to-end suite fails on any CSP violation

**Context.** A policy fails in two directions. Too loose, and the attack runs — covered by
the tests in 171–173. Too tight, and something of ours stops working: a worker that will
not start, a style that never lands. That failure is silent: the page renders and a
console nobody reads says why part of it does not.

**Decision.** `test` in `e2e/tests/fixtures.ts` extends Playwright's with an automatic
fixture that listens for the browser's own `securitypolicyviolation` event on every page
and fails the test that caused one. Reported through `page.exposeFunction`, so it survives
navigation. Every spec imports `test` from the fixtures now. `failOnCspViolation: false`
is for the one test that sets out to cause a violation — an injected `onerror` that must
be refused, and must not run.

**Consequence.** All 52 existing specs became CSP tests for free, against both backends.
The suite runs `next dev`, which allows `'unsafe-eval'`, so an `eval` that only production
would refuse is not caught here — the production build was checked by hand for M17, and
moving e2e onto a production build (a known gap since M16) would close that too.

---

## 176 — The dashboard counts what the queue lists, through the same function

**Context.** The admin dashboard's marking card read 3 above a grading queue of 5. Two
causes. The **mock** had never been brought in line with the API after M13: it counted
assignment submissions only, its "Send reminders" button linked to the reports page and
sent nothing, its expiring count included certificates that had already expired, and it
hid the cards at zero where the API shows all five. The **API** counted written answers,
but by attempt, while the queue lists them by answer — so a quiz with two written
questions was one on the card and two on the screen it opened.

**Decision.** In the API, the expansion from attempts to answers moved into
`apps/api/src/quizzes/pending-answers.ts`, and both the marking queue and the dashboard
call it. In the mock, the same, as `#pendingAnswers()`; and its five cards now match the
API's card for card — words, links, tones and counts.

**Consequence.** Tested at every level the bug lived at: a mock unit test, an API
integration test with two written answers in one attempt, and an end-to-end test that
reads the number off the card, follows its link, and compares it with the queue — on both
backends.

**Known gap, not fixed.** The cards link with filters — `?status=OVERDUE`,
`?status=DRAFT`, `?state=expiring`, `?status=INVITED` — that the four screens they open do
not read. "10 enrolments overdue → See who" opens the whole list. The API has linked this
way since M14. It is four screens of `useSearchParams` and belongs with the next pass over
those screens rather than in a security milestone. Closed by 179.

---

## 177 — The Prisma client is generated into the package

**Context.** 170 turned caching off for `@corelearn/database#build` and named itself a
stopgap. `prisma-client-js` writes the client into pnpm's virtual store, which no
package-relative `outputs` glob can name, so Turbo could not be told what the task
produces — and a task whose outputs cannot be declared must not be cached.

That generator is deprecated. Its replacement, `prisma-client`, **requires** an `output`
and does no magic generation into `node_modules` at all. The thing 170 worked around is
one Prisma had already decided to remove.

**Decision.** Migrate. `output = "../src/generated/prisma"`, `src/generated/**` added to
the `build` task's outputs, and the `cache: false` override deleted.

`runtime` and `moduleFormat` are written down rather than inferred. Inference reads the
surrounding package and would get both right today — this package is CommonJS and runs
under Node — but it makes the emit depend on ambient state, in a package whose consumer
(`apps/api`) is ESM. Two lines buy a generate that produces the same bytes wherever it
runs.

The generated directory is **not committed**. It is 3.6MB derived entirely from
`schema.prisma` and rewritten by every `prisma generate`, so tracking it would mean an
unreviewable diff on every schema change and a conflict on every concurrent one. `build`
runs `prisma generate` first, so a clean clone has it before anything needs it. Git,
Prettier and ESLint all ignore it.

**Consequence.** The build is cacheable again, and this time the cache holds everything
the task produces rather than half of it. Nothing outside `packages/database` changed:
`src/index.ts` already re-exported `Prisma`, `PrismaClient` and all nineteen enums
specifically so that nothing else imported `@prisma/client` directly, and repointing that
one file was the whole migration.

`@prisma/client` remains a dependency: the generated code imports its runtime from
`@prisma/client/runtime/client`. What moved into the package is the generated surface,
not the engine behind it.

**Provenance.** Written in a parallel session on 2026-09-24 and left uncommitted in its
worktree, where it numbered itself 171; M17 took 171–176 in the meantime. Landed here
after being verified again rather than taken on its word — delete `src/generated` and
`dist`, build, and watch `cache hit, replaying logs` restore both — and that verification
is what found 178.

---

## 178 — Builds emit everything, every time; Turbo is the incremental layer

**Context.** Verifying 177 meant deleting `packages/database/dist` and rebuilding. The
rebuild was a cache miss, as it should have been — the inputs had changed — and the API's
integration tests then failed with `Cannot find module './password'`.

`dist/password.js` was missing because the base tsconfig sets `incremental: true`, and
the build configs of `contracts`, `database` and `api` kept their buildinfo in a
`.tsbuildinfo-build` beside the package. Incremental `tsc -p` trusts its buildinfo over
the disk. With `dist` gone and the buildinfo still there, it emitted only the files whose
source had changed since the buildinfo was written — `client`, `index`, `tenant` — and
skipped `password.ts` as already built. Turbo then cached that half-built `dist` as the
output of those inputs, and replayed it.

The hazard is older than 177 and is in all three packages; 177 made it sticky. While the
database build was uncached, a bad emit lasted until somebody rebuilt. Cached, it is the
answer for those inputs until they change.

**Decision.** `incremental: false` in the three `tsconfig.build.json` files, and the
`tsBuildInfoFile` entries removed. The typecheck configs keep incremental, because
`--noEmit` has no outputs to fall out of step with.

**Consequence.** A cache miss costs a full emit — a few seconds, mostly the generated
client — and a cache hit costs nothing, as before. Reproduced before and after: with the
stale buildinfo left in place, delete `dist` and the generated client and build. Before,
three of four files; after, all four, and a second deletion is restored complete from
the cache.

Not something CI could have caught. A clean runner has no buildinfo, so its first emit is
always complete. It is a developer-machine failure, which is the kind a cache spreads.

---

## 179 — A list filter that a link can set lives in the address

**Context.** 176's known gap: the dashboard's cards link with `?status=OVERDUE`,
`?status=DRAFT`, `?state=expiring` and `?status=INVITED`, and the screens kept their
filters in component state, so every link opened the whole list. The enrolments screen
had no status filter at all, although the contract and both backends supported one.

**Decision.** `useFilterParam(key, allowed, none)` in `apps/webapp/src/lib`: the filter's
value is read from the query string and written back with `history.replaceState`, which
Next's router syncs into `useSearchParams` without a server round trip. The four screens'
status (or expiry) select use it; the enrolments screen gains the select, with an empty
state that says what was filtered rather than "Nobody is enrolled on anything".

- **Only values the screen offers are read.** Anything else in the address — a stale link,
  the wrong case — means no filter, rather than a select showing a value it has no option
  for above a list filtered by something nobody can see.
- **Replace, not push.** A filter is a view of the page, and the back button should leave
  the list rather than step back through every select somebody touched.
- **"No filter" is never written into the address.** It is the absence of the parameter.
- **Only the filters a link sets.** Category, role and group stay component state; moving
  them too would be consistency for its own sake.

**Consequence.** Each card's number is now the number of rows its link opens, with the
select showing the filter that was applied — asserted card by card in the e2e suite, on
both backends.

---

## 180 — Mail goes through Microsoft Graph, behind a transport the environment chooses

**Context.** Invitations and password resets wrote their links to a debug log; nothing in
the API could send an email. Asked, the answer was a Microsoft Entra app registration and
a no-reply mailbox on Microsoft 365. Asked and confirmed, as a paid service.

**Decision.** A `MailTransport` interface with three implementations, chosen by
`MAIL_TRANSPORT`:

- **`graph`** — a client-credentials token from Entra, then `POST /users/{mailbox}/sendMail`,
  both written against the documented protocol rather than through MSAL and the Graph SDK.
  Two requests do not need two dependency trees. The token is cached until a minute
  before it expires; a 401 drops it so the retry asks again. Errors are classed permanent
  (a 400, a 403) or transient (429, 5xx) so the queue does not retry what cannot work.
- **`mailpit`** — the catcher added to `docker-compose.yml`, through its HTTP send API.
  HTTP rather than SMTP so development needs no mail library production does not use.
- **`memory`** — an array, for tests that assert on what was sent.

**The default depends on NODE_ENV, and production has none.** Tests get memory, development
gets Mailpit, production refuses to start until told — because both possible defaults look
like a working deployment there, one sending nothing and the other sending into a container
that does not exist. Graph is never chosen just because its four variables are set: the
local `.env` carries the real registration, and the seed's people are all
`@northwind.example`.

**Consequence.** Graph's JSON `sendMail` carries one body, so production sends HTML only;
the plain-text version goes to Mailpit and to tests. `Mail.Send` as an application
permission can send as _any_ mailbox in the Microsoft 365 tenant; an Exchange application
access policy should restrict it to the one mailbox before production. That is a setting
in Microsoft's admin centre rather than in this repo, and is in `.env.example`.

**Verified against Microsoft** on 2026-10-22, with the owner's go-ahead: one test message
through this transport, from the no-reply mailbox to the owner's own address. Graph
answered `202 Accepted` and the owner confirmed it arrived. The request shape is also
unit-tested against the documentation.

---

## 181 — Every email is a delivery row, written with the event, sent by a job

**Context.** Sending inside the request would put Microsoft's latency and outages in front
of every invitation, and a crash between "invited" and "sent" would lose the email.

**Decision.** `email_deliveries`, one row per email, written in the same transaction as
the event it is about, with its pg-boss job enqueued in that transaction through
`fromPrisma(tx)`. The job sends it later and records the outcome.

The row does three jobs. It is the **outbox**: the invitation and its email commit or roll
back together. It is the **log**: what went to whom, when, and if it failed, why. And it is
**what makes reminders idempotent**: `(tenant_id, dedupe_key)` is unique, so the daily job
can offer every overdue enrolment every day and `createManyAndReturn` with
`skipDuplicates` lets through only the ones not already chased.

No bodies are stored. The job reads current data by `subject_id` and renders at send time,
so an email says what is true when it goes — and a reminder about a course finished in the
meantime is skipped, with the reason on the row.

**Consequence.** A row is `QUEUED`, `SENT`, `FAILED` or `SKIPPED`. `SKIPPED` covers a
preference switched off — still written, because the row is what stops tomorrow's run
offering the reminder again — and anything that stopped being true before sending. The
daily run re-queues anything still `QUEUED` an hour on.

---

## 182 — A credential is minted when its email is sent, not when it is queued

**Context.** An invitation or reset link carries a token. The request used to mint it and
log it. Queued, it would sit in `pgboss.job` as plaintext for as long as the job does — a
working credential in a table, which is the exact thing 120 stored session tokens hashed
to avoid.

**Decision.** The request stores a hash of a throwaway token nobody will see. The job that
sends the email mints the real token, replaces the hash in the same transaction as it
counts the attempt, and puts the token in the email. The job's payload is a tenant id and
a delivery id.

**Consequence.** The working link exists in the inbox and nowhere else. A retry mints a
fresh one, so a link from a failed attempt cannot linger. Tested by watching the hash
change and by reading the delivery row for anything token-shaped.

---

## 183 — pg-boss, in the same database, as the application role

**Context.** Email delivery and the reminders need a queue and a scheduler. Asked; the
choice offered was pg-boss, Postgres-backed, so the API needs nothing it does not already
have.

**Decision.** pg-boss 12 in a `pgboss` schema. The migration creates the schema and grants
`USAGE, CREATE` on it to `corelearn_app`; pg-boss runs as that role with
`createSchema: false`, installs and migrates its own tables, and creates a partition per
queue. Three queues: email delivery (six retries, backing off to ten minutes), daily
reminders and weekly summaries. pg-boss's schedule fires once across every running
instance. Off under test (`JOBS_ENABLED`), where tests call the delivery service directly
so an assertion never races a worker.

**Consequence.** The application role now owns tables — in `pgboss`, never in `public`.
Ownership is what lets a role read past its own row-level security, and the tenancy design
rests on the app role owning nothing that has a policy. A test now checks exactly that:
nothing in `public` belongs to `corelearn_app` (186). pg-boss's tables hold job ids and
tenant ids, not a tenant's data.

Jobs run with no request, so no tenant. `app_list_tenants()` is the third
SECURITY DEFINER function allowed to see across tenants (122 has the other two): it
returns the id, slug and name of every organisation, the same three columns
`app_resolve_tenant` already gives any hostname. Each job opens a `RequestContext` for one
tenant at a time — which is what that class's own error message said a scheduled job
should do.

---

## 184 — Events notify in-app always, and by email when the person wants it

**Context.** The API created no in-app notifications at all. The bell showed what the seed
put there; enrolling somebody, marking their work or issuing their certificate told them
nothing. The settings screen promised "in-app notifications always arrive" and offered six
email switches that governed nothing.

**Decision.** `NotifyService`, called inside the transaction of each event: enrolment by
the wizard, an assignment marked or returned, the last written answer in a quiz attempt
marked, a certificate issued. Each writes the in-app notification and a delivery row; the
row is `QUEUED` if the person is active and has that kind switched on, `SKIPPED`
otherwise. The notification's title and body come from the same message the email does,
so the bell and the inbox cannot disagree. Invitations and resets are email only — there
is no bell yet to ring — and ignore preferences nobody has had the chance to set.

**Consequence.** Self-enrolment notifies nobody: the person did it. Somebody invited but
not yet signed up gets the in-app notification and no email, because the email's button
would lead to a sign-in they cannot complete.

**The mock does not do this.** It still serves seeded notifications and creates none on
events. The e2e suite asserts email only against the API, and nothing yet asserts
notifications in the bell after an event — so the two backends can differ here without a
test noticing. Flagged rather than half-done.

---

## 185 — The daily run makes "overdue" true first; certificates ride on "due soon"

**Context.** `OVERDUE` was only ever set by the progress rollup, which runs on activity. An
enrolment whose due date passed with no activity at all — exactly the one worth chasing —
stayed `IN_PROGRESS` in the database, and the dashboard's overdue count could not see it.

**Decision.** The daily run, per tenant, in order:

1. Enrolments past their due date and not finished become `OVERDUE`.
2. **Overdue** — at most once per enrolment per ISO week, for as long as it lasts.
3. **Due soon** — within `DUE_SOON_DAYS` (three, which is what the settings screen says),
   once per enrolment per due date, so moving the date earns another reminder.
4. **Certificates expiring** inside the organisation's own reminder window, once per
   certificate per expiry date.

The weekly run records a summary for everybody active with it switched on; whether there
is anything to say — learning last week, something in progress, something due — is decided
at send time, and an empty week is skipped.

**Certificate reminders are governed by "Something is due soon"** and shown in the bell as
`DUE_SOON`. Renewing a certificate is something coming due, and a sixth switch for a
reminder most people get once a year would be clutter. The settings screen's description
now says so.

**Consequence.** Times are the installation's (`JOBS_TIMEZONE`, UTC by default), because
an organisation has no time zone of its own yet. That is a known gap for a customer whose
08:00 is not UTC's.

---

## 186 — Every tenant table's isolation is checked in the catalog

**Context.** The row_level_security migration looped over the catalog once, when every
table existed. `email_deliveries` was the first table added since, and its policy had to be
written by hand. Forgetting would have been silent: the table readable across tenants,
nothing erroring.

**Decision.** Two tests in `packages/database/src/tenant.test.ts`, against the real
catalog: every table in `public` with a `tenant_id` has row-level security enabled,
forced, and a `tenant_isolation` policy; and nothing in `public` is owned by
`corelearn_app`.

**Consequence.** Proven to bite by switching `FORCE ROW LEVEL SECURITY` off the new table
and watching the test name the table and the problem.

---

## 187 — The database package's lint, typecheck and tests wait for its own build

**Context.** Found running M18's full checks: `pnpm lint` failed in
`packages/database/prisma/seed.ts` on types that "could not be resolved", and passed when
run alone. Turbo ran the package's `lint` alongside its `build` — the API's tasks need that
build — and `prisma generate` rewrote `src/generated` while ESLint was reading it. The
package's `typecheck` ran its own `prisma generate` too, a second writer in the same race.

177 introduced it: the generated client used to live in pnpm's store, and now lives in the
package beside the files being linted. #6's CI passed on timing.

**Decision.** `@corelearn/database#lint`, `#typecheck` and `#test` depend on the package's
own `build` as well as `^build`, and `typecheck` no longer generates.

**Consequence.** Green on two consecutive runs with the cache bypassed, where the database
lint had failed the run before. Committed on the cleanup branch as well, where the bug came
from.

---

## 206 — Node 24.22.1, and the API refuses compressed request bodies

**Context.** The Node.js security releases of 21 October 2026 fix a Brotli decoder
out-of-bounds write that permits remote code execution (CVE-2026-111497), with TLS
hostname, DNS, keep-alive socket and entropy-cache fixes alongside. The repo pinned
24.18.0; the fixed 24.x is 24.22.1. Express 5's body-parser decompresses gzip, deflate
and Brotli request bodies by default, ahead of every guard, so on an unpatched Node anybody
who could reach the API — signed in or not, at sign-in for one — could hand bytes
straight to the vulnerable decoder.

**Decision.** `.nvmrc` is 24.22.1, which CI reads, and `engines` rises to
`>=24.22.1 <25`, so pnpm warns on an unpatched Node. Separately, the JSON and urlencoded
parsers are mounted with `inflate: false`: a compressed request body is refused with a
415 before anything decompresses it. Nothing CoreLearn sends compresses a request.
urlencoded is named in `configureApp` only so Nest does not mount its own, which inflates.
`bootstrap.test.ts` checks both against the real `configureApp`, without a database.

**Consequence.** The decoder is out of reach from a request whatever Node runs the API,
now and for the next zlib advisory. A client that compresses its request bodies would be
refused; there is none. Every machine needs Node 24.22.1 installed by hand.

---

## 207 — The landing page is a scroll story with a 3D mark, and Remotion stays out

**Context.** The landing page was a column of static sections. A motion kit
(`corelearn-motion.zip`, a standalone Next.js app) proposed a scroll story: a 3D hero in
React Three Fiber, a pinned section where scrolling plays a phone demo frame by frame,
a line that draws through "How it works", cards that tilt toward the cursor, and a
pricing card that grows into place. Its effects were sound; much of the rest did not fit
the repo. Its colours were near-misses of the brand's (gold #E8B53A for #F2B33D, ink,
paper and border all slightly off); its logo was nine dots on a 270° arc where the mark is
six on 260°; it used lucide icons, which lint bans; a system font rather than Figtree and
Bricolage; `#` for every link; a 70px headline where the type scale stops at 60; gold for
the first _paid_ seat, where gold means "you earned something"; and inactive story cards
dimmed to 45% opacity, which fails contrast. And the phone demo ran in Remotion's Player.

**Decision.** The kit's motion design is ported into `apps/web` and everything else is the
repo's: theme tokens (colour-mixed in CSS where a value animates), Phosphor icons, the
display face, `Button`, real routes and `signUpUrl`, and the existing header and footer.
The 3D hero is built from `BRAND_MARK_DOTS`, now exported by `@corelearn/ui`'s brand
component, so it is the logo rather than something near it. Its lighting is three's own
RoomEnvironment rather than drei, which would have been a large dependency for one job.
The header gains the kit's scroll behaviour on every page: clear at the top, frosted once
the page moves, tucked away while scrolling down past the first screen, back on the
slightest scroll up and whenever focus enters it. The story's quiet cards step back by
losing their icon's colour, not their text's contrast, and the eleventh seat is an outline.

Remotion is not a dependency. Its licence is free only for companies of up to three
people; beyond that a company licence is needed, and embedding its Player in a product is
billed by usage. That is a paid service, not this change's call to take on. The phone demo
was already a pure function of its frame number, so it now runs on a few dozen lines of
timeline helpers (`components/landing/phone/timeline.ts`) that keep Remotion's
conventions — 30fps and the same spring physics — and the scrollbar drives the frame.

three.js and React Three Fiber are in the catalog at 0.186.1 and 9.8.2 (R3F's peer range
covers React 19.3); `motion` uses the catalog's 13.4.0, not the kit's 14. three.js loads
client-side only, after first paint, with the flat mark in its place until it is ready
and for good where WebGL is missing; the canvas stops drawing once the hero is off screen.
The headline animates in CSS so it is not waiting on hydration. Reduced motion holds the
3D still, snaps the phone to each beat's finished frame and draws the lines in place.

**Consequence.** The page moves, and stays on-brand and accessible: the site's e2e suite,
axe on every page included, passes unchanged. The phone demo cannot be rendered to an MP4
as things stand. If CoreLearn wants that for ads or sales emails, it is the moment to
license Remotion: the screen moves into a composition with its imports changed and
nothing else. React Three Fiber 9.8.2 still creates a `THREE.Clock`, which three 0.186
deprecates, so the console shows that warning until R3F moves to `THREE.Timer`.

---

## 208 — The landing page tells its story at night, with one particle scene behind it

**Context.** Reviewing 207, the user found it too simple and the hero not to their taste.
They asked for a story that makes visitors want the product: 3D sections, animated cards,
animation everywhere, and the colour changed a bit.

**Decision.** The landing page is one story told on a dark page, with a single WebGL
particle scene fixed behind all of it (`components/story/`). About 9,000 points (4,200 on
a narrow screen) take a new shape for each chapter, and scrolling pours them from one to
the next: the CoreLearn mark (from `BRAND_MARK_DOTS`), twelve dim progress rings each
abandoned partway round, one path gathering them that ends in gold, three rings for the
three steps, a field with waves rolling across it, a gold seal, and the mark again. Each
`[data-stage]` section says where its shape holds; `stage.ts` turns the scroll position
into a continuous stage number from those positions, so the scene needs no knowledge of
the sections. On load every point flies in from far off; points part around the cursor;
the field sways with it. The shapes are built once from a seeded generator, so the page
looks the same on every visit.

The chapters, in order: the hero (headline left, mark right, a magnetic "Start free");
"forgotten", a passage that lights word by word as you scroll while abandoned course
cards drift past at different depths; the pinned phone demo from 207; how it works as
three cards that pan sideways and turn in 3D as they pass the middle; the features as a
six-tile grid whose tiles light under the cursor; a certificate that rises out of the
dark and leans toward the cursor; and a closing line under the mark. Then the page dawns:
a band fades night into the light page, and the price closes the story in daylight
above the site's usual footer. The other pages stay light.

The night is the theme's own dark tokens (`data-theme="dark"`), so every colour still
comes from `theme.css` and keeps its tested contrast; the brand green and gold now glow
against it. The header goes dark while it sits over the night and floats over the page
on `/` rather than taking a strip, so the story runs edge to edge. The tiles and step
cards show the product working, built from the app's own components (unit icons, avatar
group, progress ring and bar, due badge), not drawings of it. The hero headline is the
one size above the 60px scale, at up to 96px. Visible copy has no em dashes.

Reduced motion keeps every chapter and drops the movement: the scene draws once per
scroll with no drift, no intro and shapes that switch rather than pour; the passage is
lit from the start; nothing pins or pans, and the cards stack. Pinning and its tall
sections are CSS (`motion-safe:`), not JavaScript, so there is no layout jump on hydration.

**Consequence.** The site's e2e suite, axe on every page included, passes unchanged, and
the page builds static. The first visit downloads three.js after first paint, as in 207.
The story is long (about thirteen screens on a desktop) and the GPU is busy while the
night is on screen; the canvas stops drawing once the page has dawned. A device without
WebGL keeps the flat mark in the hero and reads the story without the particles.

---

## 209 — Every marketing page opens at night, and sections carry accent tones

**Context.** After 208 the user asked for the same treatment on Features, Pricing and
Contact: animated cards and sections, and other accent colours beside the brand green.

**Decision.** Each page now opens the way the landing page does: a dark `NightHero`
(`components/site/`) with drifting aurora light, slow falling stars and the headline
rising word by word, then a band dawning into the light page beneath. The header floats
over and goes dark on any page in `NIGHT_PAGES` (`lib/site.ts`), not just `/`.

The accents are tones, set with `data-tone` on any section, card or plan: leaf (the brand
green), sky, violet and teal (the theme's chart blue, violet and teal), and gold (reward,
still kept for things earned). Each sets `--tone` for fills and glows and `--tone-text`,
the hue mixed toward the text colour until it reads as text on either theme, so no new
colour needs its own contrast pairing. Small utilities (`tone-chip`, `tone-glow`,
`tone-wash`) use them, and the spotlight cards light in their card's tone.

- **Features**: the product's features orbit the mark in a CSS-3D ring that turns with
  time and scroll and tips toward the cursor; then one chapter per audience in its own
  tone and layout (learners leaf, beside a sticky phone; authors sky, around a working
  outline and publish checklist; administrators violet, a dashboard tile with a grading
  queue). Cards tip up into place, lean toward the cursor and light under it.
- **Pricing**: a calculator in the hero (slide to a team size and the month's bill counts
  to it, a dot per person; free to ten, then everyone at £4 on Team, as the plans say);
  plans in teal, leaf and violet, the recommended one with light running round its
  border; a marquee of what every plan includes; the FAQ as cards, the open one in sky.
- **Contact**: the ways to reach us fanned like a hand of cards that spreads on hover or
  focus, then the form in a card rising out of the dawn. The form itself is unchanged.

Visible copy on these pages lost its em dashes, wording otherwise kept. `marketing.tsx`
(Section, SectionHeading, FeatureCard) had no users left and is gone.

Two fixes came with it. Tailwind's `dark:` variant followed the operating system while
the theme follows `data-theme`, so a visitor with a dark OS got dark-styled inputs on the
light contact page; the marketing site now points `dark:` at `data-theme`. And the
landing page's close claimed you pay "only from the eleventh"; the pricing is £4 for
everyone on Team, so it now says that.

**Consequence.** The site's e2e suite, axe on all four pages included, passes unchanged
and every page still builds static. No WebGL beyond the landing page: the orbit, fans and
tilts are CSS 3D and Motion. The web app (apps/webapp) has the same `dark:` mismatch and
was left alone here.

---

## 210 — In the app, `dark:` follows the theme the person chose

**Context.** The components in `@corelearn/ui` carry `dark:` classes: input, textarea,
select and checkbox fill themselves with `dark:bg-input/30`, and tabs, badges and the
dropdown have dark-only states. Tailwind's default `dark:` is the operating system's
`prefers-color-scheme`, but the app's palette follows `data-theme` on `<html>`, which the
person's Light / Dark / System preference sets. The two disagreed whenever the preference
and the OS did: with Light chosen on a dark OS, the sign-in page's inputs came out
grey-filled on a light page (checked in the running app); with Dark chosen on a light
OS, the dark styles went missing. 209 found the same thing on the marketing site.

**Decision.** `apps/webapp/src/app/globals.css` declares
`@custom-variant dark (&:where([data-theme="dark"], [data-theme="dark"] *))`, the same
line the marketing site has, so `dark:` and the tokens answer to one switch. It lives
in each app's stylesheet rather than in `theme.css` because Tailwind variants are
declared where Tailwind is imported. `:where` keeps the variant's specificity at zero,
so it overrides nothing it did not override before.

**Consequence.** "System" behaves as before, because it resolves to `data-theme` from the
same media query. Light and Dark now style every component to match the page, whatever
the OS says. A third app built on `@corelearn/ui` would need the same line.

---

## 188 — Files go to an S3-compatible bucket: Cloudflare R2 in production, S3Mock locally

**Context.** M19 adds uploads for four things that had none: assignment files (the API
recorded names and pointed every download at a bundled PDF), the organisation's logo and
mark (data URLs carried in the tenant row, capped at 256KB), course covers (no way to set
one at all), and lessons' PDFs and audio (an address typed by hand). The owner chose an
S3-compatible provider, and has an R2 bucket.

**Decision.** One `ObjectStore` interface — put a stream, get a stream or a byte range,
delete — with an S3 implementation on `@aws-sdk/client-s3` 3.1153 and `lib-storage`'s
`Upload`, and an in-memory one for tests. `STORAGE_DRIVER` chooses: `s3` (the `STORAGE_*`
bucket), `local` (Adobe's S3Mock 5.2.3 from `docker-compose.yml`, path-style, any
credentials) or `memory`. Development defaults to `local` and tests to `memory`; production
has no default and refuses to start without `s3`. The Vitest config and the e2e API server
pin theirs, because `.env` holds the real keys.

S3Mock rather than MinIO: MinIO stopped publishing community images in October 2025 and
archived the repository in April 2026. Checksums are sent only when S3 requires them
(`WHEN_REQUIRED`), because the SDK's default since 2025 adds CRC32 headers that not every
S3-compatible store accepts.

**Consequence.** The same code talks to R2, S3 and S3Mock. Verified against the R2 bucket
on 2026-10-22, with the owner's go-ahead, through the API's own `S3ObjectStore`: one object
written, read back identical, read again as a byte range, deleted, and then a 404.

---

## 189 — Upload first, refer later; a daily sweep deletes what nothing refers to

**Context.** An upload has to happen when somebody chooses a file, before they press Save,
so there is always a window where a file exists that nothing uses yet — and a form can be
abandoned in it. Replacing a logo, deleting a lesson or re-sending a hand-in leaves files
behind too. Tidying each of those at the place it happens would be five places to remember.

**Decision.** `POST /files?purpose=…` stores the bytes and a `stored_files` row (under row
level security, like every tenant table) and returns `{ id, url }`. The form saves the url
as it saves any other address; the API checks, on save, that an uploaded address is in this
organisation and of the right purpose. Nothing records which record took which file.
Instead a daily job (`files-sweep`, on the reminders' schedule) collects every uploaded
address the organisation's records hold — logo, mark, course covers, lessons' `fileUrl`,
submission files — and deletes uploads over a day old that are not among them: bytes first,
then the row. The row is written before the bytes, so a crash between leaves a row the sweep
removes rather than bytes nothing knows about.

The logo, cover and lesson fields did not change shape: they already took a path or a URL,
and an uploaded file is a path. A hand-in now sends `fileIds`, which must be the learner's
own `SUBMISSION` uploads and must meet the assignment's types and size limit.

**Consequence.** A file can be referred to from two places and survives until both let go.
Deleting a user or an organisation still deletes the rows by cascade and leaves the bytes in
the bucket; neither happens in the product today, and it is listed as a known gap.

---

## 190 — A file's type is what its first bytes say, and it must agree with its name

**Context.** The browser's idea of a file's type is its extension, looked up. A renamed
executable arrives as `application/pdf`, and an HTML file named `.png` would be served back
as an image the browser might decide to sniff.

**Decision.** The API reads the first 4KB before writing anything and recognises the formats
it accepts by signature (PDF, PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg, WAV, ZIP-based and
legacy Office, UTF-8 text). The extension must be one the purpose allows and the bytes must
agree with it; the stored Content-Type comes from that agreement, never from the browser.
Hand-written rather than a library, because the list is short and fixed. Limits are
enforced while streaming, so an oversize file is refused without being held in memory.

Downloads are `nosniff`; everything but a PDF carries `Content-Security-Policy: sandbox`, so
a file opened on its own cannot run script in the app's origin (a sandboxed PDF will not open
in Chrome's viewer at all, and a PDF is only stored once its bytes said it was one). SVG is
always an attachment: it is drawn through `<img>`, where it cannot script, and downloaded if
opened. Range requests are answered with 206, which is how an audio player seeks.

**Consequence.** The same rules and wording live in `@corelearn/contracts` (`FILE_RULES`,
`submissionRules`), so the webapp refuses the wrong type or size before uploading, the mock
refuses the same files, and the API makes the final call.

---

## 191 — Uploaded files are read from the app's own origin

**Context.** A file's url ends up in an `<img>`, an `<audio>` and pdf.js. The API's helmet
defaults send `Cross-Origin-Resource-Policy: same-origin`, and the session cookie that
decides who may read a lesson file belongs to the API.

**Decision.** Every uploaded file's url is `/api/v1/files/<id>`, a path with no origin. The
webapp's `next.config.ts` rewrites that path to the API, and the proxy matcher leaves
`/api/` alone so a logo loads on the sign-in page. In production the same path can be
routed to the API by whatever sits in front of both.

**Consequence.** Files load under the page's existing `'self'` policy; nothing in the CSP
changed. Behind the rewrite the API sees its own host, so it resolves the default
organisation: right for development and a single-tenant installation, and the reason a
multi-tenant deployment should route `/api/` on each organisation's own host.

---

## 192 — The seed resets Northwind and leaves every other organisation alone

**Context.** The seeder truncated every table in `public`, which was harmless while the
seed's organisation was the only one a development database held. Since `org:create`, a
real organisation can live beside it — Corepath BPO, locally — and `pnpm db:setup` or a
single API end-to-end test (each one re-seeds) would delete it without a word.

**Decision.** The seeder deletes the Northwind tenant, by id and by slug, and relies on the
foreign keys to take everything of Northwind's with it. Checked against the catalog rather
than assumed: every table with a `tenant_id` reaches `tenants` through cascading keys, and
a rolled-back delete left no Northwind rows anywhere. The one RESTRICT on the way,
certificates to certificate templates, is handled by deleting certificates first. The level
ladder, the one table every organisation shares, is upserted instead of truncated, so it is
never missing for anyone else. The seeder names the organisations it leaves alone.

**Consequence.** Re-seeding takes about two seconds, as before, and an organisation made
with `org:create` survives it. A database seeded by the old truncating version needs nothing
special. Uploaded bytes for Northwind stay in the local bucket, as they did before.

---

## 193 — Every organisation is a subdomain, and the browser reaches the API through it

**Context.** Owner sign-up means many organisations, and the owner chose subdomains —
`corepath.corelearn.app` — over one shared address. The API already resolved the tenant
from the Host header. But the webapp sent every request straight to the API's own address
(`localhost:4000`), where the Host names no organisation, and the session cookie belonged
to that one API host, shared by all of them.

**Decision.** The browser calls `/api/v1` on the page's own origin, and the webapp's
`next.config.ts` rewrites it to the API; `NEXT_PUBLIC_API_URL` still names where the API
is. Next forwards the original host as `X-Forwarded-Host`, and the tenant middleware reads
`request.hostname`, which Express takes from that header because the app trusts one proxy
hop. Trusting it gives a caller nothing they could not get by typing that organisation's
address: sessions belong to one organisation, so a borrowed host finds nobody signed in.
The session cookie is now set by, and only sent to, the organisation's own subdomain.

Locally, `*.localhost` names an organisation whatever the base domain — browsers send them
all to this machine — so `corepath.localhost:3001` is Corepath and plain `localhost:3001`
is the default. Email links default to `http://{tenant}.localhost:3001`.

**Consequence.** No CSP or CORS change: everything is `'self'`. The end-to-end API run
passes with every request going through the rewrite. The rate limits read
`X-Forwarded-For` as before, which Next passes through untouched, so in production the
load balancer in front must append the client's address — as it already had to. The bare
domain has no "find my organisation" page yet: somebody has to know their address.

---

## 194 — An owner signs up by confirming their email; the link creates the organisation

**Context.** "Start free" went to the sign-in page, and the only way to make an
organisation was a command (`org:create`). The owner chose: confirm the email first, and
no 10-person limit until there is billing.

**Decision.** `/signup` takes the organisation's name and address and its owner's name,
email and password. `POST /signup` records a request — the password already
argon2-hashed, the token stored as a sha256 — and emails a link to
`https://{address}.corelearn.app/signup/confirm/<token>`. Following it creates the
organisation, makes the person its administrator and signs them in, on its own subdomain,
which is where the cookie has to be set; opened at any other address the link is refused
and left unused.

Requests belong to no organisation, so `signup_requests` has no row level security and the
application role has no grant on it at all. It is reached through two SECURITY DEFINER
functions, `app_create_signup_request` and `app_claim_signup_request` (which marks a
request confirmed and returns it, once) — the arrangement `app_resolve_tenant` already
uses, so a bug in the API cannot list pending sign-ups. The organisation row is created by
the application role from inside its own tenant context (the policy allows exactly that),
in the same transaction as the claim: if the address was taken meanwhile, the claim rolls
back too. The sign-up routes are outside the tenant middleware, and the session guard no
longer looks for a session where there is no organisation.

The confirmation email is sent during the request rather than queued: the outbox belongs
to an organisation and there is none yet, and someone waiting on "check your email" is
better told at once that it failed. Asking is limited to five a minute per address.

**Consequence.** Address rules — format, length, reserved names — live in the contracts
and are applied by the form, the mock and the API alike. Unconfirmed requests expire after
24 hours and are cleared a week later. The mock checks addresses and shows "check your
email", then says it cannot create organisations. No limit on people, no captcha, and no
"find my organisation" page yet.

---

## 195 — Organisations make their own certificate templates; the layout is the standard one

**Context.** Signing up a new organisation and using it showed that no course could award a
certificate. Templates only ever came from the seed, so a new organisation had none, and
there was nowhere to make one or to choose one for a course or a path.

**Decision.** Templates can be listed, created and changed — a name, and how long its
certificates last, or never — under Certificates, by whoever holds `certificate:manage`;
they are listed for anyone who builds courses or paths, because that is where one is
chosen. A course's settings and the path builder have a Certificate picker. Every new
organisation, by sign-up or `org:create`, starts with "Certificate of completion", which
never expires. Choosing a template checks it belongs to the organisation: the foreign key
alone would accept another organisation's.

The layout is not editable. Every template uses DEFAULT_CERTIFICATE_FIELDS — the learner's
name, the course, the date and the verification code — because a layout editor is its own
piece of work, and a fixed, legible certificate is better than none.

**Consequence.** Changing a template's lifetime affects certificates issued afterwards
only. Organisations made before this — Corepath and Texra locally — have no template until
an administrator adds one, which is one click. No background image, logo placement or
signature yet.

---

## 196 — Organisation settings: one page in sections, an owner, and the settings an owner needs

**Context.** The settings page mixed two ways of saving — a button for the top half, every
keystroke for the bottom, so a typed "120" was sent as 1, 12 and 120 and a minimum of 5
turned the "1" into 5 — and explained itself in implementation terms ("square mark", "a
sunken area", contrast ratios). It also lacked what an organisation's owner needs. The
owner chose all eight additions offered: the sign-in address and a help contact, a time
zone, allowed email domains, an owner role, email sender details, reminder timing, a
default certificate, and export and deletion.

**Decision.** One page with a section list alongside (across the top on a phone): General,
Branding, Learning, Email and reminders, Who can join, Owner, and — for the owner only —
Danger zone. Every section saves the same way: its own Save and Discard, "Saved" after,
a warning before leaving with changes. Numbers are checked when saved, not clamped while
typed.

Storage. Columns on `tenants`: `support_email`, `time_zone` (IANA, default UTC),
`allowed_email_domains`, `email_from_name`, `reply_to_email`, `due_soon_days`,
`weekly_summary_enabled`, `default_certificate_template_id` and `owner_id`. The help
contact and time zone are on the public `Tenant` — the sign-in page shows the contact;
reminder timing joins the learning settings there. The rest is behind
`GET/PATCH /settings/organisation` (`settings:manage`): which domains an organisation
invites from and who owns it are its own business.

The owner is one administrator, not a new role: `tenants.owner_id`. Whoever signs up or is
first invited by `org:create` owns the organisation; the migration made each existing
organisation's earliest administrator its owner. Only the owner can hand ownership over (to
an active administrator), deactivate another administrator, export everything, or delete
the organisation; nobody can deactivate the owner. The API enforces all of it, and the
screens do not offer what would be refused.

What the settings do. Invitations outside the allowed domains are refused, all or none,
naming the addresses. Emails come from the sender name, with replies to the reply-to
address or else the help contact, and dates written in the organisation's time zone.
"Due soon" uses the organisation's number of days (the `DUE_SOON_DAYS` variable is gone);
the weekly summary can be switched off for everybody. New courses start with the default
certificate; new organisations get "Certificate of completion" as theirs, and the
migration gave one to any organisation without a template. Export is one JSON document —
people, groups, courses, paths, enrolments, certificates, hand-ins — without password
hashes, tokens or uploaded files. Deletion needs the address typed out, deletes the rows
(certificates first) and then the uploaded files, and signs the owner out.

**Consequence.** The daily reminder job still runs on the installation's schedule; only
what it counts as "due soon" is per organisation. The sign-in address is shown as the page's
own origin. Deletion is immediate — no grace period or undo. The demo mock keeps the same
rules but will not delete its organisation.

---

## 197 — A square logo has the name beside it; only a wide one stands alone

**Context.** The header showed any logo on its own, on the assumption that a logo spells
out the organisation's name. Virgo uploaded its symbol — a 360×360 picture with no words in
it — and its name vanished from the sidebar. A small logo set without a full one went
further: the expanded header fell back to CoreLearn's mark.

**Decision.** The shape decides, because at 32px only a wide logo can carry a name: one at
least twice as wide as it is tall stands alone and carries the name for screen readers;
anything squarer is decorative, with the platform name beside it in words, where the
initials would otherwise be. A small logo with no full one is treated as square. Nobody
picks a layout — the picture's own proportions say which it is — and the settings preview
tells the administrator which they will get.

The shape is measured in the browser once the picture loads (its natural size, or the box
it was laid out in where the browser reports none) and remembered per address in
`localStorage` (`corelearn.logo-shape.v1.*`). The settings preview lays the logo out
exactly as the header does, so it records the shape before saving.

**Consequence.** The first visit in a fresh browser shows the name until a wide logo has
loaded, then drops it: never wrong, briefly redundant. A square logo that contains the
name in small type — a stacked lockup — gets the name again beside it, which at 32px is the
legible one.

---

## 198 — Certificates are designed from a panel, not placed freely; and admin pages use their width

**Context.** An audit of the administration area for Virgo found two things the owner
asked to fix. Certificates could be named and given a lifetime but not changed in any
other way: every one said "Certificate of completion", in the brand colour, with the same
wording (195). And several pages capped their content at a narrow column under a
full-width header — a person's page, Gamification, Grading, the certificate templates —
so cards and empty states sat off to the left of the page they belonged to, and the
dashboard showed four action cards and a stray fifth.

**Decision.** A template has a design, set on its own page (`/admin/certificates/templates/
[id]`, and `/new`), with the real certificate as a live preview beside the form. The owner
chose a design panel over a drag-and-drop canvas: a style (classic, modern or minimal),
an accent colour or the brand colour, every line of wording (heading, the line before the
name, the line before the course, an optional closing line), up to two signatures (a name
and a role), and whether the logo, the issuer and the verification code are shown. Any
combination still comes out balanced, which free placement would not promise.

It is stored as a nullable `design` JSONB column on `certificate_templates`; null is the
standard design, so no existing template changed. The positioned `fields` column (an
unused earlier idea of a layout) is left as it was. A certificate is returned with its
template's design as it is now: a new design changes how already-issued certificates
look, never what they certify — the name, the course, the dates and the code are the
certificate's own. A stored design that no longer parses reads as the standard one rather
than breaking a certificate. Accent text is mixed with the foreground colour, so a pale or
dark accent stays readable in both themes; the frame and rules take it as chosen.

Admin pages fill their width: lists, stats and empty states span the page (empty states in
a dashed frame, so they are centred in something visible), Gamification puts its settings
and levels side by side above the badges, and the dashboard's action cards are whole-card
links laid out as many-across-as-fit, so five share one row on a laptop. Forms that are
edited field by field (settings, a course's settings, the path builder, a group) keep
their reading-width column. An administrator's own profile no longer offers a Deactivate
button the API was always going to refuse.

**Consequence.** No signature images, background images or custom fonts yet; each would
be a field on the same design. The verification code can be hidden, and the designer says
what that costs: a printed copy can no longer be checked.

---

## 199 — A video lesson is uploaded or linked, and either plays in the lesson's own player

**Context.** A video lesson took one thing: an HLS manifest address, pasted in, with the
help text "Phase 2 signs these". Nobody running a training programme has one of those to
hand. The owner tried a video lesson first and asked for both: their own video uploaded,
or a YouTube (or any) video linked — playing in our player either way.

**Decision.** The lesson editor offers "Upload a file" or "Use a link", then shows the
video in the same player learners get, which also reads its length and fills it in.

- **Uploads** are a new file purpose, `LESSON_VIDEO`: MP4 (`.mp4`, `.m4v`) or WebM, up to
  1GB, checked by their first bytes like every upload (an `ftyp` box, or WebM's EBML
  header). They are stored as uploaded and streamed back with range requests — no
  transcoding service, so no new bill and no waiting, at the cost of one quality for every
  connection. The editor says to export MP4 (H.264), the one format every browser plays.
  Caption files are a purpose too, `LESSON_CAPTIONS` (`.vtt`, served as `text/vtt`).
- **Links** can be YouTube (watch, youtu.be, embed, shorts, live), Vimeo (including an
  unlisted video's hash), or a direct `.mp4`, `.webm`, `.mov` or `.m3u8` address. What a
  link is gets read off the address by `videoSourceOf` in the contracts, not stored in a
  second field, so every existing lesson keeps working and nothing can disagree with the
  address. Anything else is refused on save with one sentence saying what will do; the
  Embed lesson type remains for other players.
- **One player.** YouTube and Vimeo play through `youtube-video-element` and
  `vimeo-video-element`, from the same family as the existing `hls-video-element`: each
  behaves like a `<video>`, so Media Chrome's controls, the resume point, the speed
  preference and "watched 90%" work the same for every source. YouTube is loaded from its
  no-cookie host. Captions are offered for our own and linked files; YouTube and Vimeo
  bring their own.
- **Uploads show progress**: "312 MB of 840 MB" with a Cancel button. fetch cannot report
  upload progress, so an upload with a progress listener goes through XMLHttpRequest in
  the transport, with the same errors and parsing as every other request.
- **The API allows a request thirty minutes** instead of Node's five, so a large upload on
  an ordinary uplink is not cut off. headersTimeout is unchanged.
- The daily sweep of unreferenced uploads now counts a lesson's `playbackUrl` and
  `captionsUrl` as references, without which every uploaded video would have been deleted
  a day after it was uploaded.

**Consequence.** A browser tab has to stay open while a video uploads, and an interrupted
upload starts again; resumable uploads would need direct-to-bucket multipart uploads,
which is the next step if large files become common. A `.mov` can be linked but not
uploaded, because many are not H.264 and would not play. Learners watching a linked
YouTube video can still find it on YouTube; completion only counts what is watched here.

---

## 200 — Whoever builds courses can preview a lesson without being enrolled

**Context.** The builder's Preview link opened the course page, but every lesson on a
draft said "That lesson no longer exists": the player's endpoint answered 404 to anybody
not enrolled, and nobody is enrolled on a draft — the course cannot be assigned until it
is published. So the one time an author most wants to see a lesson as learners will, they
could not.

**Decision.** The player's endpoint answers somebody who holds a course permission
(`course:create`, `course:edit`, `course:publish` or `course:delete`) even when they are
not enrolled, with `enrollment` and `progress` both null — a preview. A learner who is not
enrolled still gets 404. In a preview the player shows a "Preview" marker, says nothing is
recorded, and links back to the builder; it reports no position and offers no "Mark
complete". Quizzes and assignments show a notice instead of their form, because an
attempt would be saved in the author's name and a hand-in would land in the marking
queue; enrolling yourself is how to try them as a learner.

**Consequence.** An enrolled author is not previewing — they are a learner on that course,
with progress, as before. Notes taken in a preview are the author's own, as anywhere.

---

## 201 — Uploads stream past the /api/v1 rewrite, which stops at 10MB

**Context.** The owner's first real lesson video failed with "Something went wrong on our
side". Uploads of 9.9MB worked and 10.1MB did not: Next forwards a rewritten request from
a copy of its body that it caps at `proxyClientMaxBodySize`, 10MB by default, and keeps in
memory. Past the cap the copy simply ends, the API waits for the rest of a multipart body
that never arrives, and after thirty seconds Next answers 500. It applies to every
rewritten request whether or not `proxy.ts` matches it. The tests had used a 250KB video.

**Decision.** `POST /api/v1/files` has a route handler of its own, which outranks the
rewrite for that one path and pipes the request to the API with Node's http client: the
same headers the API reads (cookie, content type and length, X-Forwarded-Host from the
page's host, X-Forwarded-For), byte for byte, with backpressure, nothing held in memory
and no timeout but the API's. Every other `/api/v1` request still goes through the
rewrite. Raising the cap instead would have meant holding each upload, up to a gigabyte,
in the webapp's memory. `apiTarget()` is shared by the rewrite and the route so the two
cannot disagree about where the API is.

**Consequence.** Where a load balancer sends `/api` straight to the API in production, this
route is never reached and nothing changes. Uploads were checked at 10.1, 20, 40, 150 and
300MB, with the last byte read back.

---

## 202 — The course builder uses the page; "are you sure" is a dialog

**Context.** The course builder had the same narrow left column as the pages fixed in 198:
the publish checklist and the outline stopped two-thirds of the way across, under a
full-width header. And deleting a section asked its question in a banner under the
outline, out of view of the menu that asked for it, so Delete seemed to do nothing — the
same was true of deleting a badge (under the badge grid) and revoking a certificate
(above the table). The section's question also read "Its 0 lessons go with it".

**Decision.** On wide screens the builder has two columns: the outline or settings on the
left, and on the right, kept in view, the publish checklist and the course at a glance
(lessons, length, category, who can take it, certificate, last changed). Below that
width the checklist sits above the work and the summary is left out, since it only
repeats Settings and would push the lessons down. Confirmations that sat away from their
button are now `ConfirmDialog`, in `@corelearn/ui`: an alert dialog, focus on the safe
choice, Escape to keep things as they are, and open until the action has finished or
failed, with the error inside it. Confirmations already next to their button — in the
lesson and quiz drawers, and the danger zone — are unchanged. Each section's menu is
named for its section, as lessons' already were.

---

## 203 — The publish checklist takes you to each fix, and a stand-in summary looks empty

**Context.** "Write a summary" on the publish checklist did not say where. The summary is
on the Settings tab — and there its box was already filled in, with the stand-in every new
course is created with ("Add a summary so people know what this covers."), so it looked as
if a summary had been written and the checklist was wrong.

**Decision.** Every checklist item has a button that goes to its fix: "Write it" and "Add
one" switch to Settings and bring the summary box (with the cursor in it) or the cover
image into view; "Show me" scrolls to the empty section and lights it up briefly; "Open the
lesson" and "Open the quiz" open that lesson's editor or the quiz's. Empty-section issues
now say which section (`sectionId`), which they did not. The summary box shows the stand-in
as an empty box with a hint; left empty, saving other settings keeps the stand-in, because
a course always has a summary. The stand-in is `COURSE_SUMMARY_PLACEHOLDER` in the
contracts, shared by the API, the mock and the form.

---

## 204 — A draft is for the people building it

**Context.** The owner found an unpublished course on their own learner home page. The
Enroll people wizard listed drafts (marked "draft"), and enrolling never checked a
course's status — so a draft could be assigned, and every person assigned was emailed that
they had a course they could not yet use. The learner's home page and My learning listed
whatever they were enrolled on, and a draft's course page opened for anybody signed in who
had its address.

**Decision.** Nobody can be enrolled on a course until it is published. Every route in —
the wizard, groups and paths — goes through one function, which now enrols on published
courses only; choosing only drafts is refused with "Publish it first", and a path with a
draft in it enrols on the rest. The wizard lists published courses only, and says why when
there are none. A learner never sees a draft: home and My learning leave them out, even
for enrolments made before this, and a draft's course page and lessons answer only
whoever builds courses — on a draft that is always a preview, enrolled or not.
`COURSE_EDITING` in `auth/permissions.ts` is that one list of permissions, shared by the
course page and the player.

**Consequence.** An enrolment made on a draft before this is kept, hidden, and shows up
once the course is published. The mock client follows the same rules.

---

## 205 — Certificates get typefaces, paper, patterns, a portrait page, a seal and a watermark

**Context.** With the designer in use, the owner asked for more control: more font
styles, a background colour, and a watermark whose size, look, opacity and angle they
can set — "and others that help us create our templates".

**Decision.** The design gains, each with a default so every design saved before reads
exactly as it did and no migration is needed:

- **Typefaces**, two choices: the heading and course title (your brand's, an elegant
  serif, a book serif, engraved capitals, a clean sans, a typewriter), and the learner's
  name, which may also be a script or a handwritten face; signatures follow the name.
  They are Playfair Display, Cormorant Garamond, Cinzel, Montserrat, Courier Prime, Great
  Vibes and Dancing Script, self-hosted through `next/font` with `preload: false`, so the
  CSP's `font-src 'self'` holds and a page without a certificate downloads none of them.
  The designer shows each in itself.
- **Paper**: follow the light or dark theme (as before), six presets, or any colour. The
  ink is the theme's near-black or near-white, chosen by the paper's relative luminance,
  so no paper leaves the type unreadable. The presets live in the contracts, since
  components may not hold colours.
- **Pattern**: none, dots, lines or grid, faint, in the accent colour.
- **Page**: landscape or portrait. Sizes are multiples of `--u`, a hundredth of the
  sheet's width in landscape and 1.35 of that in portrait, so type prints at much the
  same size either way; a portrait sheet prints on a named portrait `@page`.
- **A seal**: a rosette in the accent colour, drawn as SVG so it takes the template's
  colour and prints sharp. **Logo size**: small, medium or large.
- **A watermark**: words (blank uses the organisation's name) or the logo; size, opacity
  (2–40%, so it cannot drown the name), an angle from −90° to 90° with Level, Slanted,
  Diagonal and Upright as shortcuts, the certificate's or the text's colour, and one
  large mark or a repeated tile. A single mark turns about its own centre; a tile covers
  a field twice the sheet's size, turned as a whole.

**Consequence.** A logo watermark is the logo file as uploaded, so a logo with its own
background shows that background, faintly; a transparent PNG or SVG shows the mark alone.

---

## 212 — The bare domain is a front door: sign in there, and be handed off to your own organisation

**Context.** Every organisation has its own subdomain (193), but the marketing site's
"Sign in" goes to the bare domain, and that address belonged to `DEFAULT_TENANT_SLUG`.
Locally that was Corepath, so everybody signing in at `localhost:3001` was signing in to
Corepath: another organisation's administrator, who was only _invited_ at Corepath, was
refused as a wrong password, under Corepath's name. Sessions belong to one organisation and the
cookie to its subdomain, so the bare domain cannot simply sign somebody in. The owner
weighed three options: find by email and show the organisations (which tells anybody who
works where), find by email and send the links by email (which costs a trip to the inbox
on every sign-in), or sign in on the bare domain and hand off. They chose the third.

**Decision.** With `DEFAULT_TENANT_SLUG` empty, the bare domain, and any address with no
organisation, is CoreLearn's front door. The webapp finds out by asking for the tenant
and getting a 404, rather than keeping a second copy of the API's hostname rules.

- **Signing in.** `POST /front-door/sign-in` sits outside the tenant middleware, as
  signing up does. A new SECURITY DEFINER function, `app_find_memberships(email)`,
  returns the id, slug and name of each organisation where the address has an _active_
  account. It returns nothing about the account itself. The password is then checked
  inside each organisation in turn, through the same `checkPassword` and the same row
  level security that signing in at its own address uses. The checks are padded with
  checks of nothing up to three, so the response time does not reveal whether an address
  is at none, one or two organisations. A wrong password, an unknown address and an
  invited-only account all get the same 401 as anywhere else.
- **More than one organisation.** If one organisation opens, the answer is to go
  straight on. If several open, the answer is a choice of only those. The choice is
  sent back with the password, which is checked again, so nothing is remembered between
  the two requests. An organisation where the same address has a different password is
  not offered.
- **The handoff.** Going on means a 256-bit token, created inside the target
  organisation in a new `sign_in_handoffs` table. The table is under the usual tenant
  isolation, and the token is stored as a sha256. It lasts 60 seconds and works once:
  the claim is a conditional update, so two tabs get one session between them. The
  browser carries the token to `https://{slug}…/login/continue` in the URL **fragment**,
  so it never reaches a server log or a Referer header. That page removes it from the
  address bar and trades it at `POST /auth/handoff` for the normal host-only session
  cookie. It then goes on to `next`, which travels in the fragment too and is checked
  there by `safeReturnPath`. A handoff presented at another organisation's address finds
  nothing, because the row is invisible there, and the attempt does not spend it.
- **Forgotten passwords.** On the bare domain, the request runs each organisation's
  normal reset flow: its outbox, its branding, a link to its own address. The answer is
  always the same, so this also tells somebody who has forgotten their organisation's
  address where it is.
- **`DEFAULT_TENANT_SLUG`** is now only for single-tenant installations. When it is set,
  the bare domain _is_ that organisation and there is no front door. `.env.example`
  leaves it empty. The e2e API run sets it empty and runs its specs at
  `northwind.localhost`.
- **SSO** is not built. The Google and Microsoft buttons on the bare domain say they are
  not switched on yet, without "for this organization". When SSO is built, its callback
  should live on the bare domain, because Google and Microsoft want one fixed redirect
  address. The person should be matched by the email the provider has verified, through
  `app_find_memberships`, and handed off the same way. The M21 allowed domains are not
  verified and not unique, so they never decide where anybody goes.

**Consequence.** A sign-in from the bare domain is one screen, or two for somebody at
several organisations, and lands on the page they asked for at their own address.
Rejected: setting `SESSION_COOKIE_DOMAIN` to the parent domain so that the bare domain's
cookie works everywhere. It would send every organisation's session token to every
subdomain, and a browser could be signed in to only one organisation at a time. A
leftover cookie on the bare domain gets a "Sign in to reach your organisation" screen
instead of a failed shell. One argon2 check per organisation, at least three, makes each
bare-domain sign-in cost about three sign-ins of CPU, and it is limited to five a minute
from any one client, as `/auth/login` is.

---

## 211 — The course builder is two panes: the outline pinned, the lesson beside it

Numbers 206–210 are taken on other branches (Node security and the marketing site), so
this one starts at 211.

**Context.** The owner compared our builder with TalentLMS's and preferred how theirs
keeps a course's sections in view. In ours, a lesson opened in a drawer over the outline
— so the outline went out of reach, moving to the next lesson meant closing one drawer
and opening another, and the lesson had 36rem to be written in. Each lesson was a card
of two lines, so a course of any length did not fit on a screen. Outline and Settings
were tabs, and switching to the outline dropped unsaved settings without a word. And the
"Add a lesson" menu listed seven kinds in a row and then left the new lesson somewhere in
the outline to be found.

**Decision.** The builder has two panes on wide screens:

- **On the left, pinned**: back to the courses, the title, its status, Add and Publish (or
  Archive); then Overview (with how many things block publishing) and Settings; then the
  outline, one line per lesson, with the open one lit. Drag and every menu stay as they
  were (decisions 060 and 063). The drag handles are faint until a row is pointed at.
- **On the right, whatever is open.** The overview is the course's page header, the
  publish checklist and the course at a glance. Settings is the settings form. A lesson
  is its editor, inline, with where it sits ("Section 2 · lesson 1 of 3"), previous and
  next, and Preview. A quiz has two views — Questions, which opens first, and Details.
  Save bars are pinned to the bottom of the window.
- **One Add button**, grouped into "something to read or watch" and "something to do",
  plus Section. A lesson goes into the open lesson's section, or the last one, and the
  menu says which before you pick; a course with no sections gets "Section 1" first. The
  new lesson opens. Under the section being worked in, and in an empty one, there is
  "Add to this section".
- **The address says what is open**: `?lesson=<id>`, `?view=settings`, and
  `?lesson=<id>&view=details` for a quiz's details. It is written with `replaceState`,
  so a refresh or a shared link opens the same lesson, and Back still leaves the builder
  rather than stepping through every lesson visited. The page reads the query on the
  server and passes it down, so nothing needs a Suspense boundary for `useSearchParams`.
- **Leaving unsaved changes asks**, in a `ConfirmDialog` — the click that asked was in
  the outline, away from the editor (decision 202). It has a third answer now: Save them,
  Keep editing, Throw them away. Each editor reports when it has something to lose and
  exposes its save through `useImperativeHandle`, so "Save them" saves and then carries on
  to where you were going. Settings is covered too.
- Below `lg` it is one column: the outline, and whatever is opened from it in its place
  with a way back. The overview keeps its checklist above the outline, as 202 had it.

The lesson editor compares against what it last saved, not the unit the server sends
back, because the server may tidy the HTML and a lesson that still looked changed after
saving would ask about it forever.

**Consequence.** This replaces the lesson and quiz sheets (078's bar inside the sheet is
now the dialog) and the layout in 202. Without the sheet there is no Escape to close a
lesson; "Discard changes" goes back to the saved copy instead. `SortableGroups` is styled
for the narrow outline, since the builder is its only user. An in-app link away from a
dirty editor is still not caught, for the reason 078 gives; the editor says "Unsaved
changes" beside Save.

---

## 213 — A lesson is a page of blocks

212 is taken on `apex-sign-in` (signing in on the main domain).

**Context.** The owner tried TalentLMS's TalentCraft editor and wanted the same: one lesson
that holds reading, a video, a picture and a question together, rather than one lesson per
kind of thing. Asked, they chose to turn every existing lesson into a page (not to add a
page type beside the others), to have every TalentCraft block in the end (but not its AI
generation or stock pictures, which need a paid service), and to make questions on a page
practice only.

**Decision.** Reading, Video, PDF, Audio and Embed lessons are all pages:
`{ type: "PAGE", blocks: [...] }`, a union of blocks in `packages/contracts/src/page.ts`,
each with a stable id. Quiz and Assignment stay as they are. This first part brings the
blocks a lesson already had, and more: text (plain, two columns, note, tip, quote), list
(bullets, numbered, a checklist the learner ticks for themselves), image (centred, full
width, beside text either side, text on the image, carousel, grid), video, audio, PDF,
embed, divider (a line, or numbered), Continue, and a practice question. Flashcards, tabs
and accordions, process steps, a labelled graphic and charts follow, each a new member of
the same union.

- **The type stays, as a label.** A page's `type` is what it leads with — its first video,
  audio, PDF or embed, else TEXT — written on every save. So a page that is mostly a video
  still reads "Video · 8 min" in the outline, and the enum, the outline, the icons and the
  export did not change. A page cannot become a quiz or an assignment, which point at rows
  of their own.
- **"Watch 90%" moved onto the block.** `WATCH_PERCENT` was a rule of the whole unit while
  a unit could only be one video. It is a video or audio block's `requiredPercent` now, so
  a page with two videos can require both, and a page's rule is REACHED_END or MANUAL. The
  player finishes a page when its end has been seen and every required block played that
  far; the API checks the second half against `unit_progress.block_positions`, a position
  per block, which is also where each block resumes from. A position reported with no
  block, on a page with one video or audio block, is that block's — what a player opened
  before this sends.
- **Continue** ends a part; what follows stays hidden until it is pressed, and focus moves
  into the part it opens. Which parts were open is not saved: a finished page opens with
  everything showing, a half-read one from the top.
- **Practice questions** are marked in the browser, by the quiz's rules, and recorded
  nowhere. So their answers travel with the page, readable by anyone who looks; a question
  that has to count belongs in a Quiz lesson. Written answers are left out, having nobody
  to mark them. They reuse the quiz's answer inputs and its answer fields in the builder.
- **The builder** edits a page as cards, one per block, each with its style, its fields,
  and up, down, duplicate, delete and add-below; a toolbar at the end adds to the end. A
  page keeps at least one block. Save says what is missing — an image nobody has
  described, an empty point — before the API would refuse it.
- **Stand-ins** for new blocks are recognisable, and the publish check flags a page still
  holding one. The bundled samples are marked with `#placeholder`, so a lesson that really
  uses the sample PDF is not taken for an unfinished one.
- **Pictures** are a new upload purpose, `LESSON_IMAGE`: PNG, JPEG, WebP or GIF up to
  10MB. No SVG, which can carry script.
- **The file sweep** used to look for a lesson's files at the top of its content only. It
  now reads every string in every lesson, so a file in any block, at any depth, is kept —
  and the next kind of block cannot slip past it.

**Migration.** `20261029120100_lessons_become_pages` turns each lesson into a one-block
page, the block's id `<unit id>_b1` (the seeds use the same), moves "watch 90%" onto the
block, and copies a video or audio lesson's resume point to its block. It skips anything
already a page, so it is safe to run twice. Run on a copy of a development database: 64
lessons, 48 became pages, every one parses, and every page's type is its lead block's.

**Consequence.** A PDF on a page no longer finishes the lesson on its last page — the page
finishes at its end, wherever the PDF is. A learner coming back to a half-read page presses
its Continue buttons again. Whoever upgrades has to run the migration before the new API
reads its lessons: until then they do not parse.

---

## 214 — The interactive blocks: flashcards, tabs, a process, a labelled graphic, a chart

**Context.** Decision 213 made lessons pages of blocks and named five more to follow, to
finish matching what the owner liked in TalentCraft.

**Decision.** Five more members of the block union, none of them recorded and none holding
up finishing a page:

- **Flashcards**, all at once or one at a time. Each card is a real button that says which
  side is showing; words on both sides, a picture on either. The turn is a flip only for
  those who have not asked for less motion.
- **Tabs or an accordion**, from the same list of titled parts, each rich text with an
  optional picture — the shared tabs and accordion components, so the keyboard works as it
  does everywhere else.
- **A process**: an introduction, then one step at a time with Back and Next, a bar showing
  how far along, and Start again at the end. One at a time because the order is the point.
- **A labelled graphic**: a picture with numbered markers placed by percentage, so they
  stay on their spot at any width. The chosen marker's label opens under the picture rather
  than in a bubble over it, where it would hide the part it is about and be read out of
  order. In the builder, clicking the picture places a marker; number fields move it, so
  nobody needs a pointer.
- **A chart** — bars, a line, a pie, a ring or half a ring — from a short table of labels
  and numbers, drawn as SVG in the theme's `--chart-*` colours. No charting library: five
  small shapes from one table did not justify one. The numbers are always there as a table
  under "Show the numbers", and the drawing has a text description.

Their rich text is cleaned on the server like a text block's, their pictures are
`LESSON_IMAGE` uploads checked against the organisation, and Save says what is missing — a
card with a blank side, a tab without a title, a picture nobody has described. A labelled
graphic still on the stand-in picture is flagged by the publish check, like an image block.

**Consequence.** Nothing a learner does with these is kept: a card turned over, a tab
opened or a step reached is forgotten when the page is left. The chart's pie and ring leave
out negative numbers, which have no slice; bars and the line show them below the zero line.

---

## 215 — A course nobody has been enrolled on can be deleted; the rest are archived

**Context.** Courses could only be archived, and only once published — so a draft, or a
published course nobody ever took, had no way out of the list. Archiving was never a delete
by design: deleting a course deletes, by cascade, everyone's enrolment, progress and
certificate on it.

**Decision.** Delete, for administrators (`course:delete`), on any course nobody has been
enrolled on and nobody holds a certificate for. Its sections, lessons, quizzes and
assignments go with it; it comes out of any learning path, group auto-enrolment and other
course's prerequisites; its uploads are left to the daily sweep. A course somebody has been
enrolled on is refused with 409, and the question says why and offers Archive instead.

The question is asked from the API first (`GET /courses/id/:id/delete-check`), so the dialog
says what goes and what else is undone before anybody presses Delete — and the delete
checks again, since somebody could be enrolled in between.

**Restore is Publish.** An archived course goes back to published, not to draft, because
learners already on an archived course still see it, and a draft would vanish from their
home page. It goes through the publishing checklist, as Publish does: the builder's button
reads Restore on an archived course and is held back by the same checklist.

The course list has a "…" on each row — open, archive, restore, delete — and those ask
before they act, since a slip on a list lands on the wrong row, and the dialog is where a
refusal shows. The builder has Delete under a "…" beside Publish.

**Consequence.** Nothing keeps a deleted course: there is no bin to restore it from. The
dialog says so, and only administrators see it.

---

## 216 — Three views: Admin, Instructor, Learner

**Context.** The roles existed — administrator, instructor, learner — but an instructor
worked in administration, on the whole organisation's data: every course in the list (only
their own editable), every submission in the grading queue, every learner in the reports.
The owner asked for the three roles as three views, as TalentLMS has them, and chose:
a switch between them; instructors limited to the courses they teach; instructors who make
their own learning paths and enrol people on what they teach.

**Decision.**

- **A switch in the header** — Admin, Instructor, Learner — in place of "View as learner"
  and the avatar menu's "Switch to admin". By role: an administrator has all three, an
  instructor Instructor and Learner, a learner none, so no switch at all.
- **The instructor area is `/teach`**, its own sidebar (Dashboard, My courses, Learning
  paths, Enrollments, Grading, Progress) around the same screens administration uses. An
  instructor who opens an `/admin` address — a bookmark, a link in an email — is taken to
  the same page under `/teach`. Links inside the shared screens stay in the area they were
  opened from.
- **The API narrows; the screens do not.** `RequestContext.teacherId()` is the instructor
  whose courses a request is limited to, or null. An instructor's always is, whatever they
  send. An administrator's is when the request carries `X-CoreLearn-View: teaching`, which
  the instructor area's client sends — so an administrator who switches sees the courses
  they teach. It only ever narrows. Limited by it: the admin course list, the grading and
  marking queues and marking itself, the dashboard, both reports, the enrolment list,
  enrolling (only on courses they teach and paths they made — refused, not quietly
  trimmed) and resetting progress.
- **The paths list is the exception**: learners browse it too, so it is narrowed only by
  the header, to the paths the viewer made — never by role, or an instructor browsing as a
  learner would see only their own.
- **Learning paths have a maker**, `learning_paths.created_by_id` (nullable, set null if
  the person goes). An instructor manages the paths they made, from courses they teach;
  existing paths have no maker and stay the administrators'. Instructors gain
  `path:manage` and `enrollment:manage`, each decided against the row as `course:edit`
  already was.
- **The instructor area has its own client and cache.** Its own TanStack Query cache, so a
  list fetched there is never shown in administration; on the mock, a second client over
  the same data and settings, so neither saves over the other.

The instructor dashboard keeps the cards about their courses — overdue, to mark, drafts —
and drops the organisation's: invitations, certificates, the setup checklist. Its feed is
what happened on their courses.

**Consequence.** Who teaches a course is still whoever created it; there is no way yet for
an administrator to add an instructor to somebody else's course. An instructor can see a
course they do not teach by its address, as before, but not change it.

---

## 217 — Quick wins: assigning instructors, bulk actions, surveys

**Context.** Measured against TalentLMS's feature list, three gaps were small and asked for
first: an administrator could not say who teaches a course, lists could only act on one row
at a time, and there was no way to ask learners what they thought.

**Decision.**

- **Who teaches a course is an administrator's decision.** Course settings gain "Who teaches
  it": a list of the instructors and administrators to tick. Instructors see the names but
  cannot change them, so nobody can take a course from a colleague or lock themselves out
  of their own; the API refuses `instructorIds` from anybody else, and refuses anybody who
  cannot teach. Whoever creates a course still teaches it.
- **Lists act on several rows.** The courses list archives (the published ones) or deletes
  (leaving any course people are on); the users list enrols the ticked people through the
  enrolment wizard, adds them to a group without removing anybody already in it, or
  deactivates them (never yourself, the owner, or another administrator unless you own the
  organisation). Each runs the single-row action once per row, in turn, and says which rows
  were left and the API's reason for each. Every row's checkbox is named after its row.
- **Surveys are a kind of lesson.** Questions — a rating from 1 to 5, one choice, several,
  a written answer — each optional or needed, kept in the lesson's content as a page's
  blocks are. Sending the answers finishes the lesson; it is refused a second time. Each
  survey is named or anonymous, the author's choice: an anonymous response is stored
  without the person (`survey_responses.user_id` null), and one person is held to one
  response by the lesson's progress rather than by the response. Results — totals, bars,
  averages and the written answers — are a Results view in the builder, for administrators
  and the course's instructors; names only when it is not anonymous, decided by the survey
  as it is now, so switching to anonymous hides names already given.

**Consequence.** A survey cannot be changed once answered by somebody without the results
reading oddly: a question removed takes its answers out of the totals, and one added has
none. Bulk actions are one request per row, which is fine for tens of rows and slow for
thousands.

---

## 218 — Production is one server running Docker Compose, at corelearn.academy

**Context.** Nothing had been deployed. CoreLearn needs Postgres, the API with its job
queue, the app and the marketing site, with every organisation on a subdomain of its own
(193). The owner registered corelearn.academy at Hostinger and chose from the options put
to them: one virtual server running Docker rather than a managed platform, DNS moved to
Cloudflare, and one environment for now rather than staging and production.

**Decision.** Everything runs on one Linux server from `deploy/compose.yaml`:
Postgres, a one-shot `migrate`, the API, the webapp, the marketing site, Caddy and a
backup job. Only Caddy listens outside the compose network, on 80 and 443. The hosts are:

- `corelearn.academy`: the marketing site; `www.` redirects there.
- `app.corelearn.academy`: the front door, where people sign in and sign up (212). `app`
  is already a reserved subdomain, so the API resolves it to no organisation, exactly as
  the front door needs. It reaches the webapp through the wildcard rather than needing a
  line of its own.
- `{slug}.corelearn.academy`: each organisation.

`/api/*` on any subdomain goes from Caddy straight to the API. The webapp's rewrite does
the same in development, but it forwards at most 10MB of a body (201) and is a hop for
nothing in front of a proxy that can route by path. Caddy sets X-Forwarded-Host and
X-Forwarded-For, and the API already trusts exactly one proxy (193), which is now Caddy.

This single environment is staging until real customers are on it. The marketing site's
"Sign in" and "Start free" go to the front door, and email links go to each organisation's
own address (`WEBAPP_URL=https://{tenant}.corelearn.academy`).

**Consequence.** One machine is one point of failure: if it goes down, so does
everything, until it is back or rebuilt from a backup (221). A second environment, or a
managed database, is an addition to this layout rather than a redesign. Hostinger stays
the registrar; only the nameservers moved.

---

## 219 — Certificates by the DNS challenge through Cloudflare, with the records DNS-only

**Context.** A wildcard certificate (`*.corelearn.academy`) can only be issued by the
ACME DNS challenge, which means the server must be able to write a TXT record at the DNS
provider on its own every sixty-odd days. Cloudflare's API does that and is free, and the
owner already has a Cloudflare account for R2. Cloudflare can also proxy the traffic (the
orange cloud), which would hide the server and add caching. But on the free plan a
proxied request body is capped at 100MB, and a lesson video is up to 1GB (199).

**Decision.** Caddy, rebuilt with the `caddy-dns/cloudflare` module (`deploy/caddy`),
gets every certificate by the DNS challenge: the wildcard, the apex and `www`. It uses
one API token limited to Zone Read and DNS Edit on this zone. The DNS records (`@`, `*`
and `www`, all to the server) are **DNS only**, so traffic goes straight to Caddy. Port 80
is used only to send people to https.

**Consequence.** The server's address is public, and there is no CDN in front of the
static files; Caddy and Next serve them. Turning the proxy on later means a paid plan,
or uploads that go around it (straight to R2 with a presigned URL), first. Caddy keeps
its certificates and ACME account in the `caddy-data` volume. Losing it means asking
Let's Encrypt for everything again, which is rate-limited.

---

## 220 — The images: one Dockerfile, built on the server, checked in CI

**Context.** Three apps and five packages in one pnpm workspace, with Prisma's engines,
argon2 and sharp as native binaries. The images could be built in CI and pulled from a
registry, or built on the server from the repository. A registry means a token on the
server and somewhere to keep images. Building on the server needs only a read-only deploy
key, and it is one machine either way.

**Decision.** `deploy/Dockerfile` installs and builds the monorepo once, in a `build`
stage on Debian (`node:24.22.1-trixie-slim`, glibc, for the native binaries), and gives
four targets:

- `migrate` and `api` are the build stage plus a command, so they share every layer.
- `webapp` and `web` copy out only Next's standalone server (`.next/standalone`, with
  `static` and `public` beside it).

`output: "standalone"` is set only when `NEXT_OUTPUT=standalone`, which the Dockerfile
sets. Everywhere else `next build` makes what `next start` and the e2e suite expect,
without copying a traced node_modules on every build. The build runs through pnpm, not
Turbo, because Turbo hands a task only the environment variables it was told about.

`NEXT_PUBLIC_*` values are compiled into the browser bundles, so they are build
arguments rather than settings the containers read when they start. The webapp's
`NEXT_PUBLIC_API_URL` is `http://api:4000/api/v1`. The browser only uses its path, and
the webapp's server uses it whole. The sign-up form's first paint now takes the domain
from `NEXT_PUBLIC_APP_BASE_DOMAIN` instead of always saying `corelearn.app`.

`deploy/deploy.sh` fast-forwards the checkout, builds while the old containers serve,
runs `migrate` on its own, and only then swaps the containers. A failed migration stops
the deploy with the old API still up. The **Images** workflow builds every image, creates
a database from nothing, runs every migration, starts the API and both sites, checks that
each answers and validates the Caddyfile. It runs on pull requests that touch what the
images are made from.

**Consequence.** The server builds its own images, which takes a few minutes and briefly
uses most of its memory, so it needs 8GB rather than 4GB. The api image carries the
build's development dependencies too; it is larger than it needs to be, in exchange for
sharing its layers with `migrate`. Moving to a registry later changes `build:` to
`image:` in compose and adds a publish job; nothing else.

---

## 221 — Postgres beside the apps, with the development roles and a nightly backup off the server

**Context.** The two-role design (the owner migrates and bypasses row-level security;
`corelearn_app` cannot) is the tenancy guarantee, and `init-roles.sql` creates it with
a password written in the repository. A database on the same server as the apps also
needs backups that do not live only on that server.

**Decision.** Postgres 18 runs in the compose file with the same image, collation and
init script as development, so the roles and grants come from one file. A second init
script (`deploy/postgres/20-app-password.sh`) then sets `corelearn_app`'s password from
`APP_DB_PASSWORD`, before the server accepts a network connection. Both passwords are hex
(`openssl rand -hex 32`), because they go into connection URLs unescaped.

The `backup` service runs `pg_dump` in the custom format every night at `BACKUP_AT` UTC,
as the owner. pg_dump turns row-level security off and fails rather than dump a filtered
table, so only the owner can dump every organisation's rows. Each dump is kept
`BACKUP_KEEP_DAYS` days in `deploy/backups` and copied to `BACKUP_BUCKET`: a bucket of its
own, with its own token, so a key that can delete lesson files cannot also delete the
backups. `docker compose exec backup backup now` takes one on demand.

**Consequence.** Changing a password in `deploy/.env` after the database exists changes
nothing in Postgres; `docs/DEPLOY.md` has the `ALTER ROLE` that has to go with it.
Restoring is a `pg_restore` into a stopped installation, also in DEPLOY.md, and is worth
rehearsing once before there is real data to lose. Uploaded files are not in the dump:
they live in R2, whose durability is Cloudflare's.

---

## 222 — Email comes from no-reply@corelearn.academy as "CoreLearn", from an app allowed only that mailbox

**Context.** Email has gone through Microsoft Graph since M18 (180), from
no-reply@texasrenters.com, while every link in it points at corelearn.academy. M21 (196)
let each organisation choose the name its email comes from. But Graph's `sendMail` will
not let a message choose its sender's display name: Exchange sends under the mailbox's
own display name, whatever the message asks for. So the setting worked in Mailpit and
would have done nothing in production. And the app's `Mail.Send` application permission,
consented in Entra, lets it send as any mailbox in the tenant (180 left that open, to be
closed before production). The owner chose the corelearn.academy address, the name
"CoreLearn", and removing the setting.

**Decision.**

- **The address.** corelearn.academy is added to the existing Microsoft 365 tenant, with a
  shared mailbox (no licence) at no-reply@corelearn.academy whose display name is
  **CoreLearn**. SPF, DKIM (Microsoft's two selectors) and DMARC (`p=quarantine`, strict
  alignment) records are published in the domain's DNS at Hostinger (223).
  `MICROSOFT_MAILBOX` names the mailbox;
  the code does not change, because the transport has always sent as whatever mailbox it
  is given.
- **No sender-name setting.** Removed from the contracts, the API, the mock and the
  settings page, and the column is dropped (migration
  `20261125120000_drop_email_from_name`). The help text on the reply-to field says emails
  arrive from CoreLearn. `OutgoingEmail.fromName` stays, carrying the organisation's
  product name, because Mailpit shows it; the comment on it says Graph does not.
- **One mailbox, and no other.** Production gets an app registration of its own,
  **CoreLearn mail**, with no Graph permission in Entra at all. The one development has
  used may serve other things on the same tenant, and taking its tenant-wide `Mail.Send`
  away could stop their email. Exchange Online's RBAC for Applications grants the role
  "Application Mail.Send" to the new app's service principal, scoped by a management scope
  to that one address. Its Entra permissions stay empty for good: Exchange adds the two
  grants together, so a tenant-wide one would make the scope mean nothing. This replaces
  the application access policy 180 pointed to; Microsoft now recommends RBAC for
  Applications instead. The steps are in DEPLOY.md, step 2.

**Consequence.** Every organisation's email shows the same sender, CoreLearn. Replies still
go to each organisation's own reply-to address or help contact. Per-organisation sender
names would need a way of sending that lets a message choose its display name, such as a
transactional email service, which is a decision of its own. A stolen client secret can
now send only as no-reply@corelearn.academy. The secret still expires, and email stops
the day it does; DEPLOY.md says where to see when.

---

## 223 — CoreLearn shares the Texas Renters server, behind its Caddy, with certificates on demand

**Context.** 218 assumed a server of CoreLearn's own. The one the owner provided, a
Hostinger KVM 2 (2 vCPUs, 8GB), already runs Texas Renters (web, backend, Postgres 17,
Redis) and Crystal Creek Air. Their Caddy holds ports 80 and 443 and reaches its upstreams
by service name (`web`, `backend`) on the `texasrenters-prod_default` network. Those sites
use about 0.9GB of memory. Asked, the owner chose to share this server rather than buy a
second.

**Decision.** This supersedes parts of 218 to 220:

- **No Caddy of CoreLearn's own.** The routes are `deploy/caddy/corelearn.caddy`. `deploy.sh`
  writes it, with the domain filled in, into the existing Caddy's config directory, and
  reloads that Caddy only when it changed. It puts the previous file back if Caddy refuses
  the new one, because a broken file there would stop every site on the server at Caddy's
  next start. The Caddyfile imports it as `corelearn*.caddy`, a glob, so its absence is
  never fatal. That, and one global block, is the whole change to the other project's
  Caddyfile. It is made once, by hand, and backed up first (DEPLOY.md step 6).
- **Certificates on demand, not a wildcard.** The existing Caddy has no DNS provider
  module, and swapping its image would change another project's deployment. So
  `*.corelearn.academy` uses `tls { on_demand }`: each organisation's address gets its own
  certificate over HTTP on its first visit, once Caddy has asked `GET /tls/ask?domain=…`
  on the API. The API says yes to the domain, `www.`, `app.`, and the subdomain of an
  organisation that exists, and no to anything else, so nobody can spend the domain's
  Let's Encrypt limits on names of their own. The route is outside `/api`, so only the
  server's Caddy can reach it. Cloudflare's API token, and the custom Caddy build with it,
  are gone. And with them the reason for moving the DNS: asked again, the owner kept it at
  Hostinger, where the domain is registered and its Microsoft 365 records already were.
  Nothing proxies the site's names, so certificate checks reach the server and 1GB
  uploads arrive whole, as 219 required.
- **Names unique on a shared network.** The three services the proxy routes to are
  `corelearn-api`, `corelearn-webapp` and `corelearn-web`. They join the proxy's network
  as well as CoreLearn's own. Compose gives every service its name as an alias on each
  network it joins, so a CoreLearn `web` would have answered for Texas Renters' `web`.
  Postgres, migrate and backup stay on CoreLearn's network alone. Nothing publishes a port.
- **Built on GitHub, pulled by the server.** Building the monorepo takes most of the
  memory that the running sites need. The Images workflow now runs on every commit to
  `main` and, after its checks, pushes each image to `ghcr.io/corepath-bpo/corelearn-*`,
  tagged with the commit and `main`. `deploy.sh` sets `CORELEARN_TAG` to the commit it
  checked out and pulls; it stops if that commit's images are not published yet. The
  domain is compiled into the browser code, so CI builds for `CORELEARN_DOMAIN`
  (a repository variable, `corelearn.academy` if unset), which must match `deploy/.env`.
  The images are labelled, and `deploy.sh` prunes only CoreLearn's.
- **The checkout** is `/opt/corelearn`, beside the other sites. It is cloned with a
  read-only deploy key set on that checkout alone (`core.sshCommand`), so nothing else on
  the server uses it and the keys the other sites use are untouched. Corepath-BPO had
  deploy keys turned off; an organisation owner allows them.

**Consequence.** A CoreLearn deploy reloads the Caddy every site on the server shares.
The reload is graceful, and the file is rolled back on refusal, but the coupling is real:
CoreLearn's routes now live in Texas Renters' proxy directory, and a Texas Renters change
to its Caddyfile must keep the `import` and the `on_demand_tls` block. Memory is shared
too, with no limits set yet. The first visit to a new organisation's address waits a
second or two for its certificate. Moving CoreLearn to a server of its own later means
bringing back a Caddy for it, and nothing else.

---

## 224 — Production's files and backups in two new R2 buckets by the server, the backups kept 90 days and locked for 30

**Context.** Development's `.env` names the R2 bucket `corelearn`, in the Texas Renters
Cloudflare account, through a token with Admin Read & Write on every bucket in that
account. 221 gave the backups a bucket and token of their own, but left the uploads
bucket open (DEPLOY.md offered development's), and the backup bucket kept everything
until someone set a rule. R2 places a new bucket near whoever creates it unless given a
location hint, and the dashboard offered Asia-Pacific; the server is in the eastern
United States, its nearest Cloudflare location Newark. The owner chose new buckets for
both, and backups kept 90 days with the first 30 locked.

**Decision.**

- **Two new buckets**, `corelearn-uploads` (`STORAGE_BUCKET`) and `corelearn-backups`
  (`BACKUP_BUCKET`), in the same account. Development keeps `corelearn`, so test files
  never mix with real ones, and development's all-buckets token never goes on the server.
- **Both by the server:** location hint Eastern North America (ENAM), Standard storage
  class. Both private: the API streams every file itself (188), so neither has a public
  URL, a custom domain or a CORS policy.
- **One account token per bucket**, not a user token, so it outlives whoever made it:
  Object Read & Write on that bucket alone, no expiry. Checked from the server: each
  writes, reads back and deletes in its own bucket, and gets 403 from the other, from
  `corelearn` and from `inspection-media`.
- **Backups kept 90 days, the first 30 locked.** A lifecycle rule deletes `postgres/`
  objects after 90 days. A bucket lock rule on `postgres/` refuses to delete or overwrite
  one for its first 30. R2 has no write-only permission, so the key that copies a backup
  there can also delete it; the lock is what stops a compromised server from taking the
  last month of backups with it. The lock must be shorter than the lifecycle rule, or
  the rule could never delete anything, and R2's form starts at an indefinite lock.

**Consequence.** A restore can reach back 90 days from the bucket and
`BACKUP_KEEP_DAYS` (14) on the server. Nothing written under `postgres/` can be removed
for 30 days, a test file included, so checks write elsewhere (these used
`healthcheck/`, and deleted their files). Lifting a lock early takes an account
administrator removing the rule in the dashboard, which the server's keys cannot do.
Development's token can still reach every bucket in the account, these two included;
narrowing it to `corelearn` is the account owner's to do, and nothing in production
depends on it.

---

## 225 — One edge proxy for every site on the server, each with its routes in a file of its own

**Context.** 223 put CoreLearn's routes into Texas Renters' Caddy: a file in that
project's checkout, two edits to its Caddyfile, and a reload of its container on every
CoreLearn deploy. On 24 November an hPanel Docker Manager "down" action deleted
`/opt/texasrenters`, Caddyfile included. It was restored from the running containers, but
the running Caddy kept serving from memory, with the deleted folder still mounted. The
owner wants CoreLearn and Texas Renters kept apart, because CoreLearn will pull and
deploy on its own as Texas Renters does. One IPv4 address means one program on ports 80
and 443. The owner chose a neutral proxy on the same server over a second server.

**Decision.**

- **`/opt/edge`**, a compose project of its own (`edge`), runs `caddy:2.11.4-alpine` and
  alone publishes 80, 443 and 443/udp. It belongs to the server, not to any one site; its
  files have their own git history there, and its README is the reference.
- **Each site's routes are a file of their own** in `/opt/edge/caddy/sites/`:
  `texasrenters.caddy` (Texas Renters' `docker/proxy/sites.caddy`, unchanged, plus its two
  site blocks), `crystalcreekair.caddy`, and `corelearn.caddy`, which `deploy.sh` writes.
  The Caddyfile holds only the ACME email and the `on_demand_tls` question 223 added, and
  imports `sites/*.caddy`.
- **Networks.** The edge creates `edge`, which CoreLearn's three routed services join
  (`PROXY_NETWORK=edge`). It also joins `texasrenters-prod_default`, exactly as Texas
  Renters' Caddy did, so `web`, `backend` and `crystalcreekair-web-1` resolve as before.
- **The switch.** The edge's compiled configuration was identical to the old Caddy's live
  one but for the `on_demand_tls` question, and the certificates were copied, so none was
  issued again. Moving the ports took about two seconds, with every site checked before
  and after and a rollback ready. Texas Renters' `caddy` service is now under a `proxy`
  profile, locally and in its repository's pull request, and its example environment sets
  `COMPOSE_PROFILES=proxy`, so a server of its own still starts it.

**Consequence.** A CoreLearn deploy touches one file, `corelearn.caddy`, and reloads the
edge, which refuses a bad file without changing what it serves. A Texas Renters deploy no
longer touches the proxy at all. The edge's own Caddyfile changes rarely and by hand. The
cost is a copy: when Texas Renters changes `sites.caddy`, the change has to be copied into
the edge too, and its pull request says so. The `on_demand_tls` question names
CoreLearn's API in a shared file; if CoreLearn is down, only new organisation addresses
wait for a certificate. Supersedes 223's "No Caddy of CoreLearn's own" and its one-time
Caddyfile change; the on-demand certificates, unique names and images stand.

---

## 226 — The server deploys releases by itself, and puts the previous one back when a release is not healthy

**Context.** Until now `deploy.sh` brought the server up to `main` when someone ran it,
pulling the images CI had published for that commit. The owner wants what Texas Renters
has: a GitHub release is what ships, its images go to GHCR, and the server pulls each one
on its own and rolls back when it fails. Texas Renters' `auto-update.sh` asks GitHub's
releases API with a token, which stopped working for weeks when its repository went
private.

**Decision.**

- **A release is a published GitHub release whose tag is a plain `vX.Y.Z`.** The Images
  workflow runs for it as for any commit (build, a database from nothing, every
  migration, each service, the routes), then publishes the images tagged `X.Y.Z` as well
  as with the commit. A pre-release, or any other tag, is built and never deployed.
  Commits on `main` are still published by commit, for CI and for going back to one by
  hand.
- **The server finds releases through its read-only deploy key**, with
  `git ls-remote --tags`: no GitHub token on the server at all. A published release
  creates its tag; a draft has none. The checkout then follows the release's tag
  (detached), because the compose file and the routes ship with the release.
- **`deploy/deploy.sh` is the one way in**: with no argument it deploys the newest
  release if it is newer than what runs; `--check` reports; `vX.Y.Z` deploys that release,
  which is a rollback or a retry by hand. It locks, checks out the code and pulls the
  images before touching anything (a release whose images are still building waits for
  the next run), runs the migrations on their own, swaps the containers, and then needs
  the release to answer through the edge's network within two minutes: the API's new
  `/health/ready`, the site and the app. Only then does it install the routes.
- **Rollback is code, images and routes, not the database.** Migrations only go forward,
  and restoring a dump would lose everything written since. A rollback that crossed a
  migration says so in the log. A release that was rolled back is not tried again every
  five minutes; a newer release, or deploying it by hand, does.
- **`/health/ready`** answers 200 only when the API reaches its database, and 503
  otherwise. `/health` stays liveness only, which never touches the database (its
  comment explains why).
- **`corelearn-update.timer`** runs it every five minutes, scattered by up to a minute;
  the service logs to the journal and exits 1 after a rollback, so it shows as failed.

**Consequence.** Shipping is publishing a release: the server has it within about five
minutes of its images, which take about six to build. Migrations have to stay backward
compatible across one release (add, then remove a release later), or a rollback leaves a
release running against a schema it does not understand; the log says so, and a human
takes it from there. A `vX.Y.Z` tag pushed without a release would be deployed too, so
version tags are only made through releases. Supersedes 223's manual `deploy.sh` that
fast-forwarded to `main`.

---

## 227 — The sign-up link opens on the front door, which hands the new administrator on to their address

**Context.** 194 put the confirmation link on the new organisation's own address,
because that is where its session cookie belongs. In production every organisation's
address gets its certificate on demand, once `/tls/ask` says the organisation exists
(223), and before the link is followed it does not. So the first real sign-up, `virgo`,
got a link to `virgo.corelearn.academy` that failed before any page loaded
(`ERR_SSL_PROTOCOL_ERROR`). Development never shows it: local subdomains need no
certificate. Letting `/tls/ask` also approve an address with a pending sign-up would
work, but would let anybody spend the domain's Let's Encrypt limit (50 certificates a
week) by submitting sign-ups for made-up addresses and visiting them.

**Decision.** The email links to the front door, `app.<domain>/signup/confirm/<token>`,
which has its certificate already, and still names the address to come. Confirming
creates the organisation and its administrator as before, then makes a handoff inside
it (212) and answers with the organisation and the token, as the front door's sign-in
does. The page goes on to the organisation's `/login/continue`, which trades the handoff
for the session and opens `/admin`. By then the organisation exists, so that first visit
gets its certificate. The check that the link was opened at its own address is gone: the
token is what proves the email was read, and no cookie is set where it is opened.
`/tls/ask` is unchanged.

**Consequence.** A request made before this has a link on its own address that cannot
work in production. Signing up again sends a new one, because a pending request does
not hold an address (`virgo`'s did not). The handoff lasts a minute, which is enough for
a first certificate (a few seconds); if it runs out, the administrator signs in at the
address with the password they chose. Supersedes 194's "signs them in on its own
subdomain" for the link itself; what the link creates is unchanged.

---

## 228 — CoreLearn's staff have accounts of their own, a console at `console.<domain>`, and a database role that is neither the app's nor the owner's

**Context.** There was nowhere for CoreLearn itself to see the organisations using it.
Creating one was a command, there was no way to switch one off, and `SUPER_ADMIN` — which
099 calls vendor staff — was only a role inside one organisation, since every user
belongs to exactly one. The owner asked for a console on its own address, with its own
users and roles, as the place the office will manage organisations from; billing and
marketing are to follow. Asked first, as it touches auth, tenancy and the data model:
the owner chose separate staff accounts over `SUPER_ADMIN` users in a hidden
organisation, and approved the screens on a design canvas before they were built.

**Decision.** Staff are a table of their own (`staff`, with `staff_sessions`,
`staff_tokens` and `staff_audit_events`), with three roles — super admin, manager,
viewer — whose permissions are one list in the contracts, read by the API and the
console alike. They sign in at `console.<domain>` under a cookie of their own
(`corelearn.staff`, host-only, a week at most and a day idle). `console` is a reserved
subdomain, is never an organisation's address even where there is a default
organisation, and gets its certificate like `app`. The API's console routes are under
`/api/v1/console`, answer only at that address, and are marked with `ConsoleController`,
which sends them to a staff guard from inside the one global guard — so a console route
without a staff session is refused exactly as any other route without a user's.

The database is the part that matters. 122 rejected a second connection that bypasses
row level security, and this keeps that: the console works as `corelearn_console`, a
role that cannot sign in and bypasses nothing. `corelearn_app` is a member of it WITH
SET and INHERIT FALSE, so it gains nothing until it says `SET LOCAL ROLE` inside a
transaction, which only `PrismaService.console()` does, and which ends with that
transaction. What the console role may read is a list in the migration: the staff
tables, sign-up requests, organisations, and the few columns of users, courses and
enrolments that counting needs — never a password hash, never a lesson or a submission.
It may update an organisation's status and a sign-up's decision, and nothing else. The
application role can no longer update an organisation's status at all: its UPDATE on
`tenants` is now granted column by column.

The webapp serves the console's pages from `/console/…` in its route tree; the proxy
rewrites the console's address onto them and answers 404 for that path anywhere else,
prefetches included. The console has its own small client in `@corelearn/api-client`
and no mock: its screens are about real organisations or about nothing.

The first super admin is made by `staff:create`, which emails a link to choose a
password, as `org:create` invites an organisation's first administrator. Everybody after
is invited from the Staff page. Nobody changes their own role or status, and the last
active super admin cannot be removed.

`SUPER_ADMIN` as an organisation role stays in the enum but can no longer be granted:
the invitation contract excludes it. Until now the API accepted it from any
administrator and only the menu left it out.

**Consequence.** A new column on `tenants` that organisations may edit needs adding to
the application role's column grant, or saving it fails with "permission denied" — loud,
and in the first test that touches it. A bug in an organisation's request cannot read a
staff table: the tests connect as the application role and try. An injection that could
run arbitrary SQL as the application role could still say `SET ROLE`; that is the limit
of a membership rather than a second login, accepted to keep one connection, one secret
and no change to how the server is set up. The console's lists are capped at 500 rows
rather than paged, which is right until there are that many organisations. It has no
two-factor sign-in yet. Every change staff make is written, in the same transaction, to
`staff_audit_events`, which the console role can add to and never rewrite.

---

## 229 — An organisation can be suspended, and then nothing at its address answers

**Context.** With payment to come, CoreLearn needs to be able to switch an organisation
off without deleting it. The only way to stop one was for its own owner to delete it.

**Decision.** `tenants.status` is `ACTIVE` or `SUSPENDED`, with when and why. Staff with
`organisation:suspend` set it from the console, with a reason that is required and kept
to staff. `app_resolve_tenant` now returns the status, and the tenant middleware refuses
every request to a suspended organisation — public routes included — with one code,
`ORGANISATION_SUSPENDED`. The webapp shows one page for it instead of a screen of
failures. `app_list_tenants` and `app_find_memberships` leave suspended organisations
out, so no reminder emails go out for one and the front door's sign-in does not offer
it. Its address keeps its certificate, so the page saying it is suspended can load.

**Consequence.** Nothing is deleted and nobody is signed out: reactivating puts the
organisation back exactly as it was, sessions included, if they have not expired
meanwhile. Emails already queued when it is suspended still go; nothing new is queued.
Files are still served by their own route only to a signed-in session, which a suspended
organisation cannot have. A suspended organisation's address still counts as taken.

---

## 230 — A sign-up waits for CoreLearn to approve it

**Context.** Since 194, confirming the emailed link created the organisation at once.
The owner wants each request reviewed first, in the console.

**Decision.** Confirming the link now only proves the address. The request is then
`PENDING` in the console's queue, and the staff who can review are emailed that it is
waiting. Approving it creates the organisation, its default certificate, and the person
who asked as its administrator and owner, with the password they chose when they signed
up — in one transaction that records the decision as the console role and then steps
down to the application role, scoped to the new organisation, to create it. They are
emailed that it is ready, with a link to its sign-in page. Rejecting creates nothing,
takes a note that stays with staff, and sends an email that says the request was not
approved and not why. Either decision blanks the request's password hash.

The application role no longer has anything that returns that hash:
`app_claim_signup_request` is dropped for `app_confirm_signup_request`, which returns
the email, the name and the address. The table's housekeeping now clears only requests
whose email was never confirmed. Requests confirmed before this migration are marked
approved, since each already has its organisation.

**Consequence.** Supersedes 194 and 227 on what following the link does: it no longer
signs anybody in, so there is no handoff from it. 227's link on the front door stands.
Two people can now both confirm a request for one address; the first approved gets it,
and the other shows in the console as unable to be approved, to be rejected. An approved
administrator signs in with their password rather than arriving signed in. A release
running the old API against this migration cannot confirm sign-ups, because the function
it calls is gone; `deploy.sh` runs migrations before swapping, so that is the few
seconds of a deploy, or a rollback after one.

## 231 — The level ladder is part of the schema, not the demo data

**Context.** The eight levels every organisation climbs were only ever written by the
demo seeder (`prisma/seed.ts`). Production never runs it, so its `levels` table was
empty, and `PointsService.level()` threw "The level ladder is empty" on every call. A QA
run on the Virgo organisation (2026-11-25) found `GET /gamification/summary` answering
500 on every learner page — the header's points pill flickered and vanished, and the
Achievements page never loaded.

**Decision.** Migration `20261125200000_seed_level_ladder` inserts the eight steps of
`SEED_LEVELS`, `ON CONFLICT ("number") DO NOTHING`. The seeder still upserts them, so a
development database is unchanged. The throw in `level()` stays: a missing ladder is a
broken deployment, and saying so beats inventing a level.

**Consequence.** Every database that runs migrations has the ladder; the summary works
on production after the next deploy. Editing the ladder is still a migration, as the
Gamification page's "cannot be changed here yet" says.

## 232 — Whatever finishes a course earns its certificate

**Context.** The points and certificate for finishing a course were awarded by
`ProgressService.celebrate`, which ran only when the progress service's own write
finished the course. But a quiz passed, an assignment handed in and a survey sent each
complete their lesson in their own service, and run the rollup there — so when one of
them was the last lesson, the enrolment became `COMPLETED` with no certificate, no
course points and no celebration (QA run 2026-11-25, a course ending on an assignment).
The player's follow-up `POST /progress/complete` then found the course already finished
and `justCompleted` false.

**Decision.** The rollup awards them. `EnrollmentRollup.recompute` calls the new
`CourseFinish.award` (points + certificate, moved out of the progress service) at the one
moment it decides an enrolment is newly finished, whichever write got it there: a page, a
quiz, an assignment, a survey, an author deleting the one lesson somebody had left, an
enrolment. The progress service's celebration only reads: it shows when this write
finished the course, or when the course was finished at the very moment this lesson was,
within the last two minutes — the quiz/assignment/survey case.

**Consequence.** Every path to "finished" issues the certificate exactly once (the
existing check for one per learner and course stands). Handing an assignment in again a
week later does not throw confetti a second time. Courses finished this way before the
change have no certificate; an administrator can reset and the learner finish again, or a
one-off backfill can be written if wanted.

## 233 — Finished stays finished, and learners see only lessons that are ready

**Context.** The builder edits a published course live. One click on Add → Video put an
empty "New video" lesson in front of every learner, and the rollup moved somebody who had
finished — certificate and all — back to `IN_PROGRESS` 50% (QA run 2026-11-25). The
publish check already knows such a lesson is unfinished; it simply had no say once the
course was published. The owner chose this over drafts of individual changes, which would
need a schema change and a publish step.

**Decision.** Two rules. First, an enrolment with `completedAt` set stays `COMPLETED` and
100% whatever is added later; only a reset (which clears `completedAt`) starts it again.
Second, the publish check's per-lesson rules — a page still holding a block as it was
added, a quiz with no questions or a question without a right answer, a survey with no
questions, an assignment with no brief — now live in `progress/unit-readiness.ts`, and a
lesson failing them is hidden from learners on the course page, the outline rail, the
player, "next up", and the rollup's count. An author previewing (not enrolled) still sees
everything. Saving quiz questions recomputes the course's enrolments, because it can make
a quiz ready.

**Consequence.** Adding or rebuilding a lesson on a live course is invisible to learners
until it passes the check, and never re-opens anybody's finished course. A finished
learner sees a later lesson as something extra; their `unitsRemaining` may be above zero
while they are `COMPLETED`. The course's stored `unitCount` and length still count every
lesson, so a catalogue card can say one more than a learner's outline while a lesson is
being written. Existing assignments whose brief is still the stand-in are now hidden from
learners until a brief is written (235). This is not a draft system: a change to a lesson
that is already ready is still live the moment it is saved.

## 234 — A group's courses are applied to its members

**Context.** A group's "Everyone in this group takes" tab says "Saving applies this to the
people already in the group, not just to whoever joins next", and the invite dialog says
"Nothing is assigned until they accept, unless you put them in a group that enrols them".
Neither was true: nothing in the API wrote an enrolment with source `GROUP`. Saving the
list only stored it, `setMembers` noted that auto-enrolment was "deliberately not applied
here", and invitations into a group enrolled nobody (QA run 2026-11-25).

**Decision.** `EnrollmentsService.enrolFromGroup` enrols, in the caller's transaction:
when a group's list gains a course or path, everyone in the group; when a group gains a
person (the Members tab, or being invited into it), that person on the whole list.
Published courses only (204); existing enrolments are skipped and keep their source; it
never un-enrols — taking a course off the list or a person out of the group leaves their
enrolment and progress alone. Rows are `GROUP`-sourced and get the course's own due date.
The usual "you have been enrolled" notification goes out, except to someone who has not
accepted their invitation yet: the invitation is their email.

**Consequence.** The screens' promises hold. The enrolment wizard is still the way to put
a group on something once without changing what the group takes; it still records those
as `MANUAL`, which is a separate, smaller finding.

## 235 — An assignment's brief is written in the lesson editor

**Context.** An assignment lesson's editor said "There is no editor for them yet — what is
seeded is what learners see", and what was seeded was the stand-in addressed to the
author ("Describe what you want people to hand in…"), which is what learners then read
(QA run 2026-11-25). The assignment row also kept its own title, so renaming the lesson
left it "New assignment" — the name the "your work has been marked" email used.

**Decision.** `PATCH /units/:unitId/assignment` sets the brief (plain text, shown with its
line breaks), whether a written answer and/or files are taken, which kinds of file (from
`ASSIGNMENT_FILE_KINDS` in the contracts, all types the file service already checks), and
the largest file. The lesson editor shows these where the note was; a brief still holding
the stand-in opens empty with the stand-in as its placeholder, so writing one replaces it.
The stand-in is one constant in the contracts (the mock had its own). The publish check
blocks an assignment with no brief, and 233 hides it from learners. Renaming an assignment
lesson renames its assignment, and migration `20261125200100` brings existing ones into
line.

**Consequence.** Assignments are usable end to end. A due date per assignment exists in
the schema but is still not editable here; the course's due date applies.

## 236 — A save's file check runs in the save's own transaction

**Context.** The QA run (2026-11-25) saw one PDF lesson save take 21.5 s. It did not
reproduce: on production the same lesson now saves in 0.33 s, as a reading does, and
locally in 0.3 s. One real hazard was on that path, though. `FilesService.checkReference`
read the stored file through `prisma.scoped` — its own connection and transaction — while
`updateUnit` already held one, so a save held a pooled connection while waiting for a
second, which stalls whenever the pool is busy.

**Decision.** `checkReference` takes the caller's transaction and uses it when given; the
course cover and every page block's file are checked inside the save's transaction.

**Consequence.** One connection per save. The 21 s itself is recorded as not reproduced
rather than fixed.

## 237 — A quiz's title is its lesson's

**Context.** The quiz editor's Questions tab had a "Title" for the quiz and its Details
tab a "Title" for the lesson. Renaming the quiz left the outline, the page heading and what
learners saw as "New quiz" (QA #8). 235 made the same rule for assignments.

**Decision.** Saving a quiz sets its lesson's title; renaming the lesson sets its quiz's;
creating a quiz or assignment lesson titles its record as the lesson. Migration
`20261126090000` brings existing quizzes into line, keeping the lesson's title, which is
the one learners see. Saving a quiz now refreshes the course and progress views in the
builder as well as the quiz.

**Consequence.** Two fields still exist, but they cannot disagree.

## 238 — Starter words are placeholders in the builder and unfinished to the publish check

**Context.** New blocks start with real values written to look like placeholders: "Write
this lesson.", "Ask something the page has just taught", "A word to learn". Typing into a
new reading appended to the stand-in ("Write this lesson.A hazard is…"), and once anything
had been typed after it the publish check passed it (QA #4). The check also deliberately
let a list's, question's, flashcards', tabs', process's and chart's starter content
through.

**Decision.** `STARTER_TEXTS` and `isStarterText` in the contracts name the unmistakable
ones (not generic words like a matching pair's "Left"). `isPlaceholderBlock` now treats a
block as unfinished when its text still contains "Write this lesson." anywhere, or a field
is still a starter: list items, image alt text, question prompts and options, flashcard
faces, tab and process stand-in text, a labelled graphic's marker, a chart still holding
its three starter rows. A quiz question still holding "New question", "First option" and
the like is unfinished too. In the builder a field still holding a starter is shown empty
with the words as its placeholder (text block, practice question, quiz question and
options, flashcards), so typing replaces them.

**Consequence.** Through 233, a lesson still holding starter content is hidden from
learners and blocks publishing. A published lesson that has been carrying starter
flashcards or a starter question all along disappears from learners' view until it is
written; that is the intended outcome, but authors may notice it.

## 239 — Archive is in the "…" menu, behind a question

**Context.** In the builder, Publish turned into Archive in the same spot under the
cursor, with no confirmation, so the second click of a double-click archived the course
the first had published (QA #11). The courses list already asked first.

**Decision.** Nothing takes Publish's place once a course is published. "Archive course"
is in the builder's "…" menu and opens the same confirmation as the courses list.

**Consequence.** Archiving from the builder is one more click, and cannot happen by
accident.

## 240 — Reaching the end of a page counts after a minimum time on it

**Context.** A page lesson whose rule is "reach the end" finished as soon as its end was on
screen, so a short page or a one-page PDF finished the moment it opened; clicking Next
through a course of them finished it in seconds (QA #13).

**Decision.** The owner chose "end reached plus a minimum time". The player completes such
a page once its end has been seen, its required media played, and it has been open for
half the lesson's estimate, at most two minutes (`minimumReadSeconds`). Mark complete still
finishes a lesson at once.

**Consequence.** Checked in the player only, as reaching the end always was: the server has
no way to know how long a page was read and does not pretend to.

## 241 — The API writes the dashboards' activity feed

**Context.** "Lately" read `activity_events`, which only the demo seeder ever wrote, so
every real organisation's feed said "Nothing has happened yet today" after enrolments,
quiz attempts, hand-ins and completions (QA #19). It also showed only the verb phrase
("completed …"), not who did it.

**Decision.** `logActivity` writes an event, in the same transaction, when somebody is
enrolled (by themselves, the wizard or a group), passes or does not pass a quiz, hands work
in, finishes a course, publishes a course, or invites people. Course-related events target
the course, which is what an instructor's feed filters on. The feed shows the actor's name
before the summary, and its empty state no longer says "today".

**Consequence.** The feed fills from now on; nothing is backfilled. An enrolment wizard run
writes one event per enrolment.

## 242 — Anybody on a course counts as a learner in dashboards and reports

**Context.** The dashboards' People card and the "By person" report counted only the
Learner role, while "By course" and "Most taken" counted everyone enrolled, so an
administrator taking a course showed as "1 of 1 finished" beside "0 of 0 learned
something" and an empty "By person" (QA #19, #24). The owner chose "anyone enrolled".

**Decision.** People, active people and the "By person" report count anybody with an
enrolment who is not deactivated, whatever their role. "Invite your first people" on the
setup checklist is done once anybody other than the person looking exists, not once
somebody is enrolled.

**Consequence.** Instructors and administrators who take courses appear in learner
reports and exports.

## 243 — The course report shows the course's length and days to finish

**Context.** The course report's "Average time" was the course's estimate less what each
learner had left: the same estimate whatever anybody did. A course finished in four minutes
read "28 min" (QA #22). Time spent in lessons is not measured.

**Decision.** The owner chose to relabel. `CourseCompletionRow.averageMinutes` is replaced
by `lengthMinutes` (the estimate, shown as "Course length") and `medianDaysToFinish` (the
median of enrolment-to-completion days among those in the period who finished, one decimal,
null when nobody has; shown as "Same day", "1 day", "N days"). The CSV follows.

**Consequence.** The report claims nothing it does not measure. Measuring time in lessons
would be a separate, larger change.

## 244 — The marking queue says what each hand-in is for

**Context.** The grading queue's rows read "<name> · <answer> · Assignment ·
handed in Today", and the marking panel showed neither the course, the lesson nor the
brief; its history said "You sent this in", in the learner's voice (QA #20).

**Decision.** `GET /assignments/grading-queue` returns `GradingQueueItem` — a submission
with `assignmentTitle`, `courseId` and `courseTitle`. Rows and the panel name the lesson
and the course; the panel shows the brief, folded; the history reads "Handed in" for a
marker.

**Consequence.** Other submission responses are unchanged.

## 245 — Path certificates are issued

**Context.** A path with a certificate showed "Your certificate is ready" once every course
on it was finished, but nothing in the API issued path certificates (QA #27).

**Decision.** The owner chose both moments. When a course is finished (`CourseFinish`, 232),
every path with a certificate that it belongs to is checked, and anyone who has now finished
all of its courses gets its certificate. Saving a path does the same for everybody, so a
path built from courses people already finished gives them its certificate then. One per
person and path; the path's title is the certificate's.

**Consequence.** Saving a path can issue certificates, and their emails, to people who
finished its courses long ago.

## 246 — Shortcut hints show Ctrl except on a Mac

**Context.** The header search showed "⌘ K" in Edge on Windows, where the shortcut is
Ctrl K (QA #1). The command menu already answered to either key; only the hint was fixed
to the Mac's.

**Decision.** `KbdHint` takes `"Mod"` for the platform's shortcut key: ⌘ on a Mac, iPhone
or iPad, "Ctrl" everywhere else, read from `navigator.userAgentData.platform` or
`navigator.platform` through `useSyncExternalStore`. The server draws "Ctrl" and a Mac
corrects it as the page hydrates. `"Cmd"` still means ⌘, for a hint that is only ever about
a Mac.

**Consequence.** For a moment while the page loads, a Mac shows "Ctrl".

## 247 — A lesson added from "Add to this section" always opens

**Context.** Adding a lesson sometimes opened it and sometimes did not (QA #2). The new
lesson was opened from `mutate`'s `onSuccess`, and "Add to this section" is shown under an
empty section — so the lesson it added could remove the button, and TanStack Query drops
`mutate`'s callbacks once the component that called it has unmounted. The top Add button
never unmounts, which is why it always worked.

**Decision.** The lesson is opened from `mutateAsync`'s promise, which settles whatever
became of the button. New lessons are titled by `newUnitTitle`: "New reading", "New PDF"
— not "New pdf" (QA #5).

## 248 — "Rename" in a section's menu

**Context.** A section's "⋯" menu had Move up, Move down and Delete; renaming was only by
clicking the title (QA #3).

**Decision.** "Rename" is first in the menu and starts the same inline edit, through a
`handle` on `InlineEditableText`. It starts once the menu has finished closing, in
`onCloseAutoFocus` with the menu's own focus return prevented — otherwise the menu hands
focus back to its button, which blurs the new input and ends the edit before anything is
typed.

## 249 — A PDF or audio lesson names its file

**Context.** A new PDF lesson's file field held a made-up address,
`/media/sample-guide.pdf#placeholder` (QA #5), and after an upload it showed
`/api/v1/files/01a2…`, so an author could not tell which file was attached (QA #7).

**Decision.** `GET /files/:fileId/details` answers with the stored file's name, type and size
to whoever may download it, and is signed-in only (the file itself stays public for logos).
`FileAddressField`, used for PDF and audio blocks, shows an uploaded file as
"Fire plan.pdf · 240KB" with Open, "Upload a different file" and "Use a link instead";
a link as the link; and the starter address as an empty field. Nothing about what is stored
changes: a block still holds one address, and the starter is still what the publish check
calls unfinished.

**Consequence.** One small request per uploaded file shown in the editor, cached for the
session.

## 250 — The quiz editor says what saving keeps

**Context.** The quiz editor warned "Saving clears every attempt anyone has made at this
quiz", but saving keeps every attempt — deliberately, since questions are recreated with
their ids so past results still refer to them (QA #9). The warning only put authors off
fixing typos.

**Decision.** It now reads "Attempts already submitted keep their answers and marks. Your
changes apply to attempts submitted after you save." That is what happens: an attempt is
marked against the quiz as it is when it is submitted.

## 251 — One word for each thing: enrolments, lessons, Progress

**Context.** The same pages said "Enrollments" and "enrolment" (QA #14), the player's
footer said "Next unit" where the rest said "lesson" (QA #15), and the instructor sidebar's
"Progress" opened a page headed "Reports" (QA #23).

**Decision.** British spelling, as the rest of the interface already uses: "Enrolments" in
the sidebars, page titles and the console. Learners only ever see "lesson": the footer, the
shortcut list and the locked-lesson hint. The reports page is headed by the area's own name
for it — "Progress" for instructors, "Reports" in administration. Addresses (`/enrollments`)
and code names are unchanged.

## 252 — "Add an option" puts the cursor in the new option

**Context.** After "Add an option" the focus stayed on the button, so a keyboard user typing
straight away (a space) added yet another blank option (QA #16).

**Decision.** The new option's field takes the focus as it appears. It shows its starter text
("Another option") as a placeholder (238), so typing writes the option.

## 253 — A page for addresses that go nowhere

**Context.** A mistyped address showed Next.js's bare black "404 | This page could not be
found." with no header, branding or way back (QA #17).

**Decision.** The owner chose to build it in the sign-in screens' look rather than design it
first. `app/not-found.tsx`: the organisation's mark over one card, "This page isn't here",
the address that was asked for, and "Go to the home page"; the help contact below. It
serves signed-in and signed-out people alike, and also answers any `notFound()`.

## 254 — The wizard records how each person was enrolled

**Context.** Everything the enrolment wizard made said "manual" in the How column, so an
enrolment that came through a group could not be told apart later (QA #26).

**Decision.** Per person and course: "group" for somebody not picked by name, "path" for a
course not picked on its own, "manual" otherwise — a group wins over a path. The mock decides
the same way.

**Consequence.** Existing rows keep "manual"; nothing says which of them came from a group.

## 255 — Small copy and layout slips

**Context.** "1 courses" in the path builder, "1 people" on a group in the Enrol dialog, a
long path name pushing the Enrol dialog's list past its edge, and the category field
offering "Health and safety" to an organisation that already has "Safety" (QA #26, #28).

**Decision.** `formatQuantity` says one of a thing in the singular. The dialog's lists are
`min-w-0` fieldsets — a fieldset is otherwise as wide as its longest line — so a long name
is cut short. The category field leaves out a built-in suggestion that shares a word with
one of the organisation's own categories, ignoring filler and everyday words such as "and"
and "skills".

## 256 — The certificate Garamond loads as the variable font

**Context.** The webapp's production build failed now and then in CI, on PR #30 and on
`main`, with "Module not found: Can't resolve '@vercel/turbopack-next/internal/font/google/font'"
and "next/font/google queries have exactly one entry", always in Cormorant Garamond. Google
Fonts sometimes serves that family's fixed weights (we asked for 500 and 600) from
`fonts.gstatic.com/l/font?kit=…&skey=…&v=v21`, and Turbopack carries the font's address in
an import query that the `&`s split into several entries. Other families, and this one's
variable font, are served from plain `/s/….woff2` addresses. Whether Google answers with
`kit` addresses varies from request to request, which is why a re-run sometimes passed.

**Decision.** `fontCertGaramond` names no weights, so next/font asks for the variable font
(300–700), which covers the 500 and 600 the certificate uses. Nothing else changes.

**Consequence.** If Google starts serving other fixed-weight families this way, the same
failure will name them; the same change applies, or the font can be self-hosted with
`next/font/local`.

## 257 — Prices are in US dollars

**Context.** The marketing site priced the Team plan at £4 per person a month and said
prices excluded VAT. CoreLearn is sold in US dollars.

**Decision.** The same figure, in dollars: Free is $0, Team is $4 per person per month, and
the pricing page says prices are in US dollars and exclude sales tax. The calculator formats
amounts with `Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })`, so a
large team reads "$1,200". The home page's close says $4 too. The site's `lang="en-GB"`
and British spelling are unchanged; only the money changed.

**Consequence.** No price appears in pounds anywhere on the site. The figures are still
hard-coded in the pricing page, the calculator and the home page's close.

## 258 — Staff set the website's prices in the console

**Context.** The Team plan's price and the size of the free plan were written into the
marketing site's pages, so changing either meant a code change and a release. The owner
asked for them to be changed from the console, by super admins and managers, with viewers
able to see them; and approved the Pricing screen on the console's design canvas. Nothing
in CoreLearn bills anybody or enforces the free limit yet, so these are the numbers the site
quotes, not what anyone is charged.

**Decision.** One row in a new table, `website_pricing` (migration
`20261126120000_website_pricing`): `team_price_cents` and `free_up_to`, with CHECK
constraints for one row, a price from $0.01 to $999.99 and a free plan of 1 to 1,000
people. Money is whole US cents. It starts at what the site said: $4, free to ten.

- **Who changes it.** New permissions `pricing:view` (every role) and `pricing:edit`
  (manager and super admin). `GET` and `PUT /api/v1/console/pricing`, as
  `corelearn_console`, which may read the row and update its two numbers and nothing else.
  Each change is a line in the staff record, in the same transaction, saying what it
  replaced ("Changed the Team price from $4 to $4.50"); saving what is already there
  records nothing. The console's Pricing screen shows a preview of the site's sentence and
  three sample bills, and the last twenty changes.
- **How the site reads it.** `GET /api/v1/pricing`, public and outside the tenant
  middleware, like signing up, through a SECURITY DEFINER function,
  `app_website_pricing()`: the application role has no grant on the table itself. The
  marketing site's server asks it, by `API_URL` (`http://corelearn-api:4000/api/v1` in
  `deploy/compose.yaml`), never the browser. The home, pricing and features pages are
  regenerated at most once a minute (`revalidate = 60`), so a change shows within about a
  minute with no secret to share and no call from the API to the site.
- **When the API cannot be asked.** While building (CI has no API) and in development the
  site uses the old prices, $4 and ten. When serving, a failed request fails the
  regeneration instead, and Next keeps the last page it made; the defaults never overwrite
  prices staff set.
- Counts of twelve or fewer are words in the copy ("free until you have ten"), larger ones
  figures; the home page draws at most twenty seats.

**Consequence.** Prices change without a release. The first visitor after a deploy sees the
page as it was built, with the default prices, while the page regenerates; everyone after
sees the stored ones. The plans' names and what each includes are still in code. Adding
another number for staff to set is another column and another field, not another table.

---

## 259 — Staff make roles of their own, from the contract's list of permissions

**Context.** The console had three roles, written into the code. The owner asked for a
console that gives "full control", with roles that can be assigned and adjusted, and
approved the Roles screen on the design canvas before it was built.

**Decision.** The three built-in roles stay and cannot be edited. Beside them a super
admin makes custom roles: a name, a description and a list of permissions, stored in
`staff_roles`. A member of staff's `role` is one of the three or `CUSTOM`, and
`custom_role_id` says which; a CHECK constraint holds the two together. What a custom
role may grant is the contract's permission list minus two — managing staff
(`staff:manage`) and managing roles (`role:manage`) — because whoever holds either can
give themselves the rest. The contract's schema refuses both before the API is reached.
Permissions are read from the role on every request, so changing a role, or moving
somebody to another, changes what their open session may do at once. A role with people
in it cannot be deleted (the foreign key is RESTRICT, and the API says so in words).
Every change to a role is recorded with what was added and removed.

Two permissions are new: `audit:export`, and `role:manage` for the Roles page. Managers
read the audit log and do not export it.

**Consequence.** A permission added to the contract is on offer to custom roles as soon
as it is added to `STAFF_PERMISSION_GROUPS`, with no migration. One retired from the
contract stops counting wherever a row still lists it, because the list is filtered
through the contract when it is read. The Staff page lost its table of what each role
may do: that is the Roles page now, which anybody who can see the staff can read.

---

## 260 — Every member of staff signs in with a second factor

**Context.** A staff account opens every organisation, and was protected by a password
alone. The owner approved a design in which two-factor is required of everybody; the
alternative, required for super admins only, was offered and not taken.

**Decision.** Time-based one-time codes (RFC 6238: SHA-1, six digits, thirty seconds),
from any authenticator app. The arithmetic is forty lines over `node:crypto` in
`totp.ts`, checked against the RFC's vectors, rather than a dependency on the path that
guards everything. A right password earns a _pending_ session: a row with no
`verified_at`, which the guard lets through to the two-factor routes and treats as no
session anywhere else. A code, or the first time setting the authenticator up, is what
stamps it. There is no switch to turn two-factor off, for an account or for the
installation.

- A code is accepted for its step and one either side, and never twice: the last
  accepted step is kept on the account.
- Five wrong codes lock the second step for fifteen minutes. The count is on the
  account, so signing in again does not reset it.
- Eight recovery codes, shown once, stored hashed, each good for one sign-in.
- The secret is stored encrypted (AES-256-GCM) under a key derived from
  `SESSION_SECRET`, so a copy of the database is not a copy of anybody's second factor.
- A password-reset link proves the email and no more; it leads to the code step.
- Moving to a new phone, and making new recovery codes, ask for the password and a
  current code first.
- A lost phone and lost codes: a super admin resets that person's two-factor from their
  page. When nobody can — the only super admin is the one locked out —
  `staff:create --email … --reset-two-factor` does it from the server.
- A sign-in from a browser the account has not used before emails the account.

The QR code is drawn in the browser (`qrcode`, a new dependency of the webapp), so the
secret is sent to nobody to be drawn.

**Consequence.** Every existing staff session ends when this is deployed, since none has
a `verified_at`; each person signs in once more and sets two-factor up as they do.
Changing `SESSION_SECRET` makes every stored secret unreadable: sign-in then fails at
the code step for everybody until their two-factor is reset, which DEPLOY.md now says
beside the setting. Somebody with the server's environment and its database could work
out codes; somebody with either alone cannot. Staff sessions are unchanged otherwise: a
week at most, a day idle, and now fifteen minutes to finish the second step.

---

## 261 — The audit log is one table, with who, as what and from where

**Context.** `staff_audit_events` recorded what staff changed, and the console showed the
last 200 with no way to search them. Sign-ins were recorded nowhere.

**Decision.** Sign-ins and security changes are audit events like any other: actions
under `auth.` (signed in, wrong password, wrong code, locked, recovery code) and
`security.` (two-factor set up or reset, password set or changed, sessions ended). One
table, so "everything this person did" and "every attempt on this account" are the same
query with a different filter. Each entry now keeps the role its author held, as its
name read then, and the address and browser the request came from. The Audit log page
searches the summary and the email, filters by person, by area and by period, sorts
either way, and pages on the server; the organisations list pages and sorts the same
way. Both export to CSV — every row the filters match, to 10,000 — and exporting is
itself recorded. A cell that a spreadsheet would run as a formula is defused with a
leading apostrophe, because a summary carries text somebody outside typed.

A wrong password is recorded for an account that exists and not for an address nobody
has: the first is something its owner should see, the second would fill the log with
whatever a scanner typed.

**Consequence.** Entries from before this have no role, address or browser, and show
blank. The console's database role can still add rows to the table and never change or
remove one, so the log cannot be tidied from the console; trimming it, if it is ever
wanted, is a migration. The sign-up requests list and the staff list are not paged: one
is a queue that should stay short and the other is a team.

---

## 262 — Limits are columns the organisation reads and cannot write

**Context.** Nothing bounded what an organisation could hold, and the plan for the
console (M31) puts billing two milestones away. Staff needed a way to say "sixty people,
twenty gigabytes" now, and for it to mean something.

**Decision.** Three nullable columns on `tenants` — `seat_limit`, `storage_limit_gb`,
`published_course_limit` — where null is no limit. Staff set them by hand on the
organisation's Limits and features tab, with a reason that goes in the audit log. They
are enforced in the API, in the transaction that would add to the thing limited
(`tenancy/limits.ts`):

- **People** counts active and invited accounts. Inviting, reactivating, and accepting
  an invitation that has no row behind it are refused at the limit; an invitation list
  that will not fit is refused whole, as the allowed-domains rule already is. Counting
  takes an advisory lock for the organisation, so two lists sent at once cannot both
  take the last place.
- **Storage** is the sum of `stored_files.size_bytes`. An upload is refused before it is
  read if the organisation is already full, and taken back out if its bytes took it
  over.
- **Published courses** leaves the course being published out of the count, so
  republishing one is never refused. There is no unpublishing here; the way under the
  limit is to archive.

A limit lower than what is already there removes nothing. It refuses the next addition,
with a sentence that says what the limit is, how much is used and who to write to, under
the error code `LIMIT_REACHED`.

The application role's UPDATE on `tenants` is a list of columns (228), and none of the
new ones is on it. An organisation cannot raise its own limit however the request is
made; a test asks the database directly.

**Consequence.** Limits are per organisation and typed in, not derived from a plan; M33
replaces the typing, not the columns. Storage is whole gigabytes. Staff inviting an
administrator from the console are held to the limit too: going past it is raising it
first, which is its own line in the log. `support@corelearn.academy` is written into the
messages as the address to ask; it is a constant in the contracts, and the mailbox has
to exist.

---

## 263 — Features are on unless switched off, and off hides rather than deletes

**Context.** The same tab needed to turn parts of the product off for an organisation.

**Decision.** `tenants.features_disabled` lists what is off; everything else is on, so a
feature added later is on for everybody without a migration. Four to begin with:

- **Certificates**: none is issued when a course or path is completed. The menu entries
  go, and the certificates pages say the feature is not part of the plan.
- **Their own branding**: the organisation is shown with CoreLearn's colour and no logo.
  Its own are kept in the row and return when the feature does. Changing them is refused.
- **Video uploads**: an upload with the lesson-video purpose is refused.
- **Reports export**: the Export CSV button on Reports is hidden.

The organisation's features travel with its settings (`TenantSchema.features`), so the
screens hide what the API would refuse (`FEATURE_OFF`).

**Consequence.** Reports export is the one switch the API cannot enforce: the file is
made in the browser from the same rows the page shows, so somebody determined could
still copy the table. Certificates already issued stay valid and their public
verification page still answers. Single sign-on was on the approved design as a fifth
switch and is not built, because there is no single sign-on to switch.

---

## 264 — What staff may change about an organisation, and deleting one

**Context.** The console could suspend an organisation and nothing else. Renaming one,
fixing its address, or rescuing one whose owner had left meant a database session.

**Decision.** The console role gains UPDATE on nine columns of `tenants` (name, slug,
owner, contact, tags, the three limits, the features) and nothing inside an
organisation. Whatever it does in there — inviting an administrator, signing people
out, deleting — it does as the application role scoped to that organisation
(`leaveConsoleForTenant`), after writing the audit line in the same transaction.

- **Address.** Changing it takes effect at once and keeps no redirect: old links answer
  "not found". Everybody is signed out, and the administrators can be emailed the new
  address. The page says all of this before the button works.
- **Ownership** goes only to an active administrator of that organisation, with a
  reason; the new owner and the one before are emailed.
- **Notes and tags** are staff's own. Notes live in `organisation_notes`, a console
  table the application role cannot read; the organisation never sees either.
- **Deleting** is `organisation:delete`, a third permission no custom role can hold
  (259). It asks for a reason, the address typed out, and a current authenticator code,
  and removes what the owner's own "delete organisation" removes, the same way. The
  audit entry, which names the organisation, outlives it.

New permissions: `organisation:edit`, `organisation:limits`, `organisation:delete`,
`people:view`, `people:manage`. Managers get all but delete; viewers get `people:view`.

**Consequence.** A deleted organisation cannot be restored from the console; a backup is
the only way back. Wrong codes on the delete form count towards the same fifteen-minute
lock as at sign-in. Notes cannot be edited or removed once written.

---

## 265 — Staff can find anybody and help them back in, and still see nothing of theirs

**Context.** Support starts with "I can't sign in", from a person, not an organisation.
The console had no way to find a person.

**Decision.** A People page over every organisation: search by name or email, filter by
organisation, role and status, sort, page and export. From a person's panel staff can
send a password link (the organisation's own reset email; staff never see the link),
sign them out everywhere, deactivate and reactivate them. Each asks for a reason and is
an audit event under `person.`. An owner cannot be deactivated until ownership is
transferred.

The console role reads the same nine columns of `users` it always could, plus enough of
`auth_sessions` to count them and of `stored_files` to add sizes up. It has no grant on
a course, a submission or a password hash, so "cannot see their work" is the database's
rule and not the screen's.

**Consequence.** Signing in as a user is not here: it is M32's decision. A person in two
organisations is two rows. Reactivating from the console is held to the organisation's
limit on people like any other.

---

## 266 — An invitation can be sent again, and only the newest link works

**Context.** An organisation's Users page listed people as Invited with no way to send
them the email again — when it went to junk, was deleted, or ran out after fourteen
days. Only CoreLearn's staff could, from the console (DECISIONS 264).

**Decision.** Whoever can invite people (`user:invite`) can send an Invited person a fresh
invitation, from their row on the Users page, from their own page, or several at once
by ticking rows on the Users page and choosing Resend invites:
`POST /users/:userId/resend-invitation`, once per person, one after another, as the other
bulk actions do (DECISIONS 217). The bulk action only sends to people still Invited and
says how many of those ticked it left out. It is a new invitation with a new link, good for
fourteen days from now, from the person who pressed the button, in the role the person
holds now. Every earlier link of theirs stops working at once, here and when staff resend
from the console, so the newest email is the only one that does anything: a person holding
two live links could accept one and later reset their password through the other, and an
older email still in the queue would otherwise go out after the new one.

It keeps to the organisation's allowed email domains, like the first invitation. Somebody
who has accepted, or is deactivated, has nothing to resend. And it waits five minutes after
the last invitation to that person: every invitation leaves from CoreLearn's one address,
whose reputation every organisation shares, to an inbox that has not agreed to anything.
That wait is the limit that matters, since only people already invited can be sent one,
so the route has no throttle of its own beyond the API's general one; a tighter one would
refuse a bulk resend part-way through. The refusals name nobody, so a bulk resend's summary
puts everybody refused for the same reason into one sentence.

**Consequence.** No activity-feed line, since that would need a new `ActivityAction` and a
migration; the invitation row (who sent it, when) and the email delivery log are the
record.

## 267 — A course can make each lesson wait for the one before it

**Context.** An organisation building a watch-and-read course with no quiz (a guide for
its instructors) needs learners to go through it in order: not jump to the last lesson,
not tick lessons off out of order. `Unit.isLocked` had been in the contract since phase
1 and was always false; the player already had a locked state nobody could reach.

**Decision.** A course setting, "Lessons unlock in order" (`courses.lessons_in_order`),
off unless an author turns it on; existing courses keep any order. With it on, a lesson
is open when every lesson before it is finished, or when it is finished itself. So
finished lessons stay open to look back at, even after an author puts a new lesson in
front of them, and everything after the first unfinished lesson is locked. Lessons still
being written (233) are not in the learner's course, so they hold nothing up. The rule is
one pure function in the contracts (`lockedUnitIds`), shared by the API and the mock.

It is enforced by the API, not the player. For somebody enrolled on the course, a locked
lesson's player response carries its title and place but not its content (null), plus
the lesson to finish first (`unlockAfter`). Recording a position or a finish on it, or
starting, checking or sending its quiz, opening its assignment brief, handing work in or
answering its survey, is refused with `LESSON_LOCKED` (422). The outline marks it
`locked`, and so does `isLocked` in the course detail. An author previewing a course they
are not on sees everything open. Nothing is stored per learner: switching the setting on
locks whatever each learner has not reached yet, and switching it off opens everything.

**Consequence.** The course detail (`GET /courses/:slug`) still includes every lesson's
content, including the locked ones, because the overview's contract requires it. A
learner who reads the raw response can read a locked page's text. They still cannot play
it, record progress on it or finish it. Withholding it there too is a contract change
left for later.

## 268 — A lesson is finished only when it has had what it asks, and the server checks

**Context.** Mark complete finished any page at once (240 kept it as a way round the
minimum time), and "watched 90%" was checked against the playhead, which a learner could
drag to the end. Anyone could finish a course without reading or watching it, and a
script needed no time at all.

**Decision.** In every course, a page is finished only when:

1. its must-watch video and audio blocks have been watched that far, and
2. it has been open for its minimum time (half the lesson's estimate, at most two minutes),
3. and its end has been reached.

Pages that finish on reaching their end then finish by themselves, as before. Mark
complete, for the few finished by hand, stays greyed out until then, with the reason
beside it. The server checks the first two:

- **Minimum time.** `unit_progress.opened_at` is stamped by the first write for the
  lesson. The player sends that write when the lesson opens, and a finish earlier than
  the minimum (less five seconds' slack) is refused.
- **Watched time.** The player reports how far it has played without skipping (the
  frontier, not the playhead). The server credits that into `block_watched` no faster
  than real time allows: never more than twice the seconds since the last credit (or
  since opening), plus five seconds' slack. Twice, because the player offers up to 2× and
  watching at double speed is still watching all of it. The clock moves on with every
  report, so time spent re-watching the start is not saved up for skipping the end.
- **Grace.** Finishing compares against `block_watched`, less a two-second grace for coarse
  time updates and whole-second lengths.

Reaching the end is the player's word, and the server does not pretend otherwise. A
lesson already finished is never made unfinished, and finishing it again asks nothing.

**Consequence.** Nothing was backfilled: `block_positions` was the playhead, so it is no
evidence of watching. Lessons already finished stay finished. A must-watch video
half-watched before this starts its count from zero, and resumes no further on than it
was watched. A player tab left open from before the release sends no watched time, so it
cannot finish a must-watch page until it is reloaded. A script can still finish a page,
but only by spending the real time: it cannot be done in one request. The server cannot
tell whether the learner was looking at the screen, and nothing here claims it can.

## 269 — A must-watch recording cannot be skipped ahead of what has been watched

**Context.** The other half of 268: a learner should not be able to drag past what they
have not seen.

**Decision.** Only on blocks an author set to "has to be watched" (any `requiredPercent`;
new video blocks start at 90%), until that much has been watched, after which the
recording is free. Rewinding, and playing forward again up to the furthest point watched,
always works. Blocks set to "nothing has to be watched" can be scrubbed as before, and
the builder now says which is which under the field.

How it holds, by source:

- **Our controls.** The bar, the ten-second buttons and the arrow keys send seek requests
  to the media-chrome controller. A capture listener there turns one past the frontier
  into one to the frontier, so the playhead never moves.
- **Anything else.** Native `<audio>` controls, Vimeo's and YouTube's own controls, the
  transcript, the console: a `seeking` or time update past the frontier is put back to
  it, with a notice saying why. That covers files, uploads, HLS (`hls-video`), YouTube
  and Vimeo, which all raise those events.
- **YouTube's keys.** The embed's keyboard shortcuts (`disablekb`) are turned off on
  must-watch videos, since its number keys jump a tenth at a time.

**Consequence.** What cannot be enforced, plainly: on a free Vimeo account Vimeo shows its
own controls, so a drag there jumps and is undone a moment later rather than prevented.
A learner who opens the YouTube or Vimeo video on its own site can watch it however they
like, but none of that counts here. Watching in another tab while this one plays counts,
because nothing in a browser can tell where somebody is looking.

## 270 — Email goes to Graph as MIME, with its plain-text version, and the mailbox keeps copies

**Context.** Invitations to Corepath BPO, whose mail is on a Microsoft 365 tenant of its
own, have been arriving in Junk. SPF, DKIM and DMARC for corelearn.academy all check out
in DNS, so the cause is the receiving filter's view of the message, or of a domain a few
weeks old. The headers of a junked copy, which would say which, have not been seen yet.
One thing in the message was in our code: Graph's JSON `sendMail` takes one body, so the
transport sent the HTML and dropped the plain-text version `renderEmail` writes, and a
message with only HTML counts against it with spam filters. Microsoft does not document
whether Exchange adds a plain-text part of its own on the way out. The owner chose to send
both anyway, knowing it might change nothing and that the mailbox would keep copies.

**Decision.**

- **MIME.** Graph is handed the whole message as MIME, base64 in a `text/plain` body, the
  form it documents: `multipart/alternative`, plain text first and HTML last, so clients
  show the HTML, both quoted-printable UTF-8. `mail/mime.ts` writes it against RFC 5322,
  2045 and 2047 rather than with a mail library, for the reason 180 gives for Graph.
- **Headers stay headers.** Every value is one line: line breaks and other control
  characters become a space, so a course title or a name cannot add a `Bcc:`. Anything
  not plain ASCII is an encoded word, and lines stay within 76 characters. An address a
  header could not carry is a permanent failure before Microsoft is asked anything.
- **No From.** Nor `Date` or `Message-ID`: Exchange sets them, and sends as the mailbox
  under its own display name whatever a message says (222).
- Mailpit is unchanged; its send API already takes both versions.

**Consequence.**

- JSON's `saveToSentItems: false` has no documented MIME counterpart, so the no-reply
  mailbox keeps a copy of everything it sends: member invitations (live for fourteen days),
  password resets (an hour), console staff invitations. Anybody who can open the mailbox
  could use them. So nobody is given access to it, and a retention tag empties its Sent
  Items after a day (DEPLOY.md, step 2). Exchange applies that about once a week, so a
  copy can last days.
- Not yet tried against Microsoft. The first live send should show a 202, CoreLearn as the
  sender, and a message source that is `multipart/alternative` with our plain-text part.
  If Exchange replaces the parts with its own, or Corepath's verdict does not change,
  going back to JSON is a revert of this one change, and ends the copies.
- Whether this is what moved Corepath's mail into Junk stays open until the antispam
  headers of a junked invitation are read.

## 271 — The end of a page counts anywhere in the window, and an author can type the share

**Context.** An instructor watched the whole of the instructor course's first video
("Watched 2:38 of 2:38") and the lesson after it stayed locked. Measured, not guessed:
the player counted a page's end only once it was in the top 90% of the window
(`rootMargin: -10%`). Scrolled all the way down, a page's end sits about 90px above the
bottom: 65px of sticky footer and 24px of padding. In a window taller than about 900px,
that is inside the bottom tenth. At 1920×960 the end stopped at 870px, short of the
864px line. So on a full-HD screen no page taller than the window could ever be
finished, whether it was a video, a PDF or a long reading. The footer kept saying "Read
to the end of the page" at the end of the page. Smaller windows, like the one the
feature was checked in, never showed it. Separately, the user asked to set the share of
a video that has to be watched to a value of their own, such as 80%.

**Decision.**

- **The end counts anywhere in the window**, with no margin held back. That can always
  be reached, whatever the footer's height. The cost is that the last line or so of a
  page may still be behind the translucent footer when it counts. The minimum time on
  the page (268) is what stops racing through, not this margin.
- **What was watched reaches the server before the finish does.**
  - Progress reports now go one after another. Two at once both read the old credit, and
    if the older one is saved last, the time watched since is lost.
  - The moment a video or recording meets its share, it reports that point before asking
    to finish, instead of relying on the report from the time update before.
- **The share is the author's to type.** The list keeps nothing, half (50%), nearly all
  (90%) and all, and adds "A percentage I choose": a whole number from 1 to 100. The
  contract already allowed any of those, so nothing changes in the data. Until that much
  has been watched by playing, skipping ahead is put back (269). After that the rest of
  the recording is free. Skipped parts never count, because only played time moves the
  frontier.

**Consequence.** Lessons that could not be finished on large screens can now be
finished, with no change to the data. A learner stuck on one opens it again. What they
watched is already credited, so they only wait out the page's minimum time.
Two tabs on the same lesson can still send reports at once; the server does not lock
the row, and that case is rare enough to leave.

## 272 — A course has a stage and a level, typed or picked like its category

**Context.** Corepath's HR lists its learning programme as a table: Stage, Level,
Duration, Subject/Functional Area, Course Title, Brief Overview, Intended Learning
Outcomes, Intended Learners, Competency Developed and Delivery Method. Three of those
are already a course's: subject area is its category, the title is its title and the
overview is its summary. The user asked for Stage and Level on courses, as columns in the
courses list. Stage is where in an employee's development a course belongs ("Entry",
"First 30 Days", "First 60 Days", "First 90 Days", "4–6 Months"). Level is the career
level it is for: every course in the table is "Probationary".

**Decision.** The user chose:

- **Stage and Level only.** Duration, outcomes, intended learners, competency and
  delivery method stay out for now.
- **Free text with suggestions, like the category**, not a fixed list each organisation
  manages. Both are optional: `courses.stage` and `courses.level` are nullable text, and
  every existing course starts with neither. Migration
  `20261203090000_course_stage_and_level`; nothing backfilled.
- **The file's courses are not created.** Authors fill the fields in.

How it works:

- The admin Courses table has Stage and Level columns, and a filter for each beside
  status and category. A course without one shows a dash, which a screen reader reads as
  "Not set", and sorts last whichever way the column is sorted.
- The New course dialog and the course's Settings have both fields. A blank box is
  none; the API refuses a blank string, because null is how to clear one.
- Suggestions are the organisation's own values plus `SUGGESTED_COURSE_STAGES` (the
  file's five) and `SUGGESTED_COURSE_LEVELS` ("Probationary", and "Regular", which the
  file implies: the probation ends in regularisation). An organisation's own spelling
  replaces a suggestion's, matched without case.
- **Sorting follows the journey, not the alphabet.** The suggested values sort in the
  order they are listed, and an organisation's own come after them, alphabetically. Free
  text still gets "Entry" before "First 30 Days" and "4–6 Months" last, in the column,
  the filter and the suggestions.
- `GET /courses/stages-and-levels` lists every stage and level in use, drafts included,
  behind the same permissions as the categories' list.
- **`level` is not the points ladder's Level** (the `levels` table a learner climbs).
  They share a word, and the field's comments say which is which.
- The organisation export includes both.

**Consequence.** Learners do not see either yet: the catalogue, course page and reports
are unchanged. A fixed, ordered list per organisation would need a settings screen and
a migration from whatever free text is in use by then. The fields the file has and a
course does not are a separate change, if wanted.

## 273 — A lesson is shown a part at a time, and only a must-watch recording holds Next

**Context.** The learner screen was a sidebar of every lesson with the lesson on the
right, scrolled as one long page. The user wanted the learner to see the course first and
then nothing but the lesson, full screen. They also wanted each section of a lesson on a
screen of its own, with Next held only by a video's watch share ("for those text
sections we can just click next ... no need for timer"). PDFs were to open in a viewer
built in. The ten screens were approved on a design canvas first. The course builder's
layout is left for a later canvas.

**Decision.** Words, as on the canvas: a course has **modules** (sections), a module has
**lessons** (units), and a lesson has **parts**.

- **Parts come from the blocks the author already writes.** Each video, audio, PDF and
  embed block is a part of its own. A Continue block ends a part and is not shown.
  Everything else between them (text, lists, images, dividers, callouts) is one reading
  part. A part with nothing but dividers is dropped, and a lesson always has at least one
  part. Nothing is stored; `lesson-parts.ts` works them out each time, so every existing
  lesson already has parts.
- **The player is full screen.** The header has Course home, the module ("Module 2 of 4
  · title") over a bar with a piece per module, and Contents, Notes and Keyboard. The
  lesson list moved into a Contents drawer, and notes into a Notes drawer. Focus mode
  and its F shortcut went with the sidebar they hid. The footer has Previous, the part
  dots and what is holding the learner, and Next. A video part is only as wide as the
  window's height allows, so the whole picture and its controls are on screen at once.
- **Next.** On a reading, PDF or embed part, Next works at once. On a part with a
  must-watch video or recording, Next is greyed out with a lock until the block's
  `requiredPercent` has been watched ("Watch 90% of the video to go on · 72% to go").
  Under the video, the share watched so far sits beside when Next opens ("Watched 18% of
  the video", "Next opens at 90%").
  Previous and Next walk the parts, then on into the next or previous lesson. Going back
  into a lesson opens its last part. J and K do the same.
- **No timer, and no reading to the end.** The minimum reading time of 268 and the
  read-to-the-end marker are gone from the player, the mock and the API
  (`minimumReadSeconds` is deleted). The server still refuses a finish while a
  must-watch block has not been credited as watched (268), and still credits watching
  no faster than real time.
- **A lesson finishes by itself** when the learner is on its last part and every
  must-watch block in it has been watched. Mark complete is gone; embeds (`MANUAL`)
  finish the same way. Quizzes, assignments and surveys finish as before.
- **Where the learner was.** The part is kept per enrolment and lesson in the browser, so
  a lesson reopens where it was left unless it is finished. A link to a moment in a video
  (`?t=`) opens the part that holds it.
- **Module complete.** Finishing a module's last lesson shows a Module complete screen
  before the next module, with the header saying how far through the course instead
  ("3 of 5 lessons done · 13 min to go"): how many modules are done, what the next one holds, and Start
  Module N or Back to the course home.

**Consequence.** This supersedes 268's minimum time and 271's end-of-page rule; 268's
watch credit and 269's no-skipping are unchanged. A page could now be finished by
paging through it without reading, which the user chose: reading cannot be proved, and
the timer only annoyed people who were reading. Long pages written before this stay one
reading part until their author adds a Continue block where they want a break.

## 274 — Plain lesson text takes on a shape when it is written like one

**Context.** The user asked to "fancy a bit" the text and document sections. Authors write
in a plain editor, and asking them to pick layouts for every paragraph would slow them
down for little.

**Decision.** The player reads the shape the author already wrote and draws it:

- **A reading part opens with a band**: chips for the lesson, the part ("Part 2 of 3 ·
  Reading") and the minutes, the lesson's title, and the text's first paragraph as a
  lead. Text that opens by repeating the title as a heading has that heading dropped, so
  the title is not shown twice, and the paragraph after it is the lead.
- **Terms.** A bulleted list where every item starts with a bold term and a dash or colon
  ("**Hazard** — anything that could hurt someone") becomes numbered term cards. Plain
  list blocks written "Term — text" do the same.
- **Steps.** A numbered list of two or more items, with no start number and no list inside
  it, becomes step cards joined by a line.
- **Callouts.** The Note style is a blue "Good to know" box, and Tip a green one.
- **What is next.** A reading part ends with a card naming the next part of the lesson.
- **Documents.** A PDF part shows its file and page count above a viewer built in: page
  thumbnails, zoom from 50% to 200%, fit width, full screen, and page by page. A
  downloadable PDF keeps its Download button, and one that will not open offers the
  download instead.

Anything else is drawn as it was written. The shapes are worked out from the sanitised
HTML in `text-shapes.ts`. Nothing new is stored, and the editor is unchanged.

**Consequence.** Existing lessons look better with no work from their authors. Authors who
want cards have to write lists in the shape above. A list that only nearly fits stays a
list, because a wrong guess would look worse than none.

## 275 — Progress is a percentage everywhere, and a course opens on its home

**Context.** The user asked for "a progress bar with percentage on each courses or learning
path too". The course page also had to be where a learner sees what is ahead before
starting (273).

**Decision.**

- **The course home is first.** Continue and Start on the learner's home, My learning
  and paths go to `/courses/<slug>`, not straight into the player. It shows the course
  (modules, lessons, total time, certificate), the learner's progress as a big
  percentage with "x of y lessons done", and the button that carries on (Start course,
  Continue lesson or Review course). Below are the modules as foldable cards, each with
  its lessons, minutes and its own percentage. On a phone, the percentage and the button
  sit in a bar at the bottom.
- **`ProgressBar` can show its percentage** (`showPercent`): the number above the bar,
  with the time left beside it. A grid course card shows it for any course someone is
  on, 0% included; a catalog tile, which has no percentage, shows none. The row layout
  puts "N%" in its line once a course is started.
- **My learning has a Learning paths section** under the courses: a large ring with the
  percentage, a short bar per course and "x of y courses finished". It lists only paths
  with a course the person is on, each under the tab its percentage puts it in, and
  hides while a category filter is on, since paths have none.
- **Paths.** A path's percentage is the average of its courses' percentages, with a
  finished course counted as 100. Each course counts the same, whatever its length, so it
  agrees with "2 of 4 courses done" beside it. It never rounds up to 100 while a course
  is unfinished. The paths list shows a ring with the percentage, a short bar per
  course and the time left. The path page shows the ring beside "x of y courses done",
  and each started step shows its own percentage.
- The paths list loads each path's detail (`usePathDetails`) rather than adding progress
  to the list endpoint: there are only ever a few paths, and the path page then opens
  from cache. Finishing a lesson refreshes paths' details along with the course.

**Consequence.** Percentages replace 2-of-3 wording only where both fit; the words stay
beside the numbers for anyone who does not read rings. A course with many lessons moves
by small steps, which is accurate. Changing the paths list endpoint later would remove
the extra requests.

## 276 — A course is planned in one list, and a lesson is built a part at a time

**Context.** The user found four things wrong with building a course: too many steps to
start one, a lesson's parts could not be seen while editing it, a lesson's type was
asked for and then its blocks were picked again, and how much of a video had to be
watched was buried at the bottom of the block. Nine screens were drawn on a design
canvas and approved before any code ("Approved, build it"). The user chose "outline
first" for a new course and "part by part" for a lesson.

**Decision.**

- **The outline is planned in one list.** Creating a course opens `?view=outline`: modules
  with their lessons as lines to type, each a lesson, quiz, assignment or survey. Enter
  adds the next line. One request, `POST /sections/outline`, builds or changes the whole
  outline in a transaction: it renames, reorders, moves lessons between modules, makes
  the new ones and deletes what the list leaves out. Deleting asks first, in the screen,
  and the endpoint refuses another course's ids and the same id twice. New lessons are
  made empty (the placeholder of 061), so the publish checklist still catches
  them. "Skip, I will add as I go" leaves the course as it was.
- **A lesson is one kind.** The Add menu offers Lesson, Quiz, Assignment, Survey and
  Module. An empty lesson opens asking "What does this lesson start with?": reading,
  video, PDF, audio or embed. That choice is its first part, not a type it keeps: the
  stored type still follows what it leads with (213).
- **The editor shows parts, as learners get them (273).** A strip at the top lists the
  parts, and each part is a card with its number, kind, the watch share for a video or
  recording, Join with the part before, move and delete. A reading part holds blocks,
  with "Split here" between them and its own Add bar; video, PDF, audio and embed are a
  part each. "New part" goes between cards. Parts are worked out from the blocks
  (`part-blocks.ts`, mirroring the player's `partsOf`), and Continue blocks are written
  only between two reading parts, so nothing new is stored and block ids are kept.
- **The watch share is a pill on the part.** "Next opens at 90% watched" opens a short
  choice: straight away, half, nearly all, all of it, or a typed percentage. The card
  says what learners will read under the video. The value is the block's
  `requiredPercent` as before (269, 271).
- **Course home replaces Overview.** The builder opens on the page learners see before
  they start, edited in place: cover, category, stage, level, title, summary, the four
  worked-out numbers, About this course and the modules, with the publish checklist
  beside it. Settings keeps who can find it, what finishing means, order, due date,
  certificate and who teaches it, and saves only those fields.
- **Words.** "Section" is "Module" wherever an author reads it.

**Consequence.** A course's skeleton takes one screen instead of a menu trip per lesson,
and an author sees the screens a learner will page through. A lesson's kind can no
longer be picked from the Add menu, only its first part when it is opened. Old lessons
open on their parts with no change. The instructor course's builder lessons and the
explainer video's builder scenes describe the old screens and need redoing.

## 277 — A course's level is a tag learners see, and the catalogue filters by it

**Context.** 272 added a Level to courses as the career level a course is for
("Probationary", "Regular"), seen only in the admin's list. The user meant something
else: how far along a course is meant for, the way a course is "Level 1" or "Beginner",
shown to the people choosing it.

**Decision.** The user chose:

- **On the course, optional**, as before. Lessons don't get one.
- **Still typed or picked**, with new suggestions in this order: Beginner, Intermediate,
  Advanced, Level 1, Level 2, Level 3 (`SUGGESTED_COURSE_LEVELS`). Levels an organisation
  already uses follow them, alphabetically, so nothing typed under 272 goes missing.
- **Learners see it and filter by it.** Approved on a Design canvas first.
- **Stage is unchanged**: the journey, for the people who build courses.

How it works:

- **The tag.** `LevelTag` (packages/ui) is a pill with the level's name and three rising
  bars: Beginner and Level 1 fill one, Intermediate and Level 2 two, Advanced and Level 3
  three (`courseLevelSteps`, matched without case). A level an organisation typed itself
  shows its name alone, because there is no telling where it sits. A screen reader hears
  "Level: Beginner"; the bars are hidden from it.
- **Where it shows.** On the cover of each catalogue card, top left, and beside the
  category on the course page. A course without a level shows nothing. My learning,
  learning paths and the home page don't show it yet.
- **The catalogue's Level filter** comes after Length and lists only the levels its
  published, catalogue-visible courses use, from `GET /courses/catalog/levels`, sorted
  like the admin's (`compareLevels`, now in `apps/webapp/src/lib/course-labels.ts`). The
  filter is left out while no catalogue course has a level. The route has two segments so
  that it cannot hide a course whose slug is "levels", as `catalog` and `categories`
  already hide theirs.
- **The builder says who sees what.** Under Category, Stage and Level on the course home:
  "Learners see the level on the course and can filter the catalog by it. They don't see
  the stage."
- Saving a course now refreshes the catalogue's cached pages and levels too.
- The demo organisation's courses use Beginner, Intermediate and Advanced, and one
  catalogue course has none.

**Consequence.** Nothing moves in the database: the column, its migration and the admin
list stay as 272 left them. A course already set to "Probationary" or "Regular" keeps
that value, and learners now see it, until somebody changes it. The suggestions no
longer offer those two, but an organisation that used them still gets them in its list.

## 278 — A slug cut at sixty characters is trimmed again

**Context.** Loading eighty courses into an organisation through the API, three could not
be created: `POST /courses` answered 500, every time, for titles such as "MAINTENANCE
PRO_How to Upload Invoices and Track Work Order Status". The slug was built by trimming
the hyphens off each end and then cutting at sixty characters. Sixty characters into each
of those three slugs there is a hyphen, so the cut left one on the end. `SlugSchema` does
not allow that, the course was refused when it was read back inside the same transaction
(`toCourseDetail`), and the transaction rolled back: nothing was saved and the author saw
"Something went wrong on our side". Learning paths built their slug the same way.

**Decision.** One function, `slugBase` (`apps/api/src/common/slug.ts`), builds the slug for
courses and for learning paths, and trims the end again after the cut. Nothing else about
a slug changes: the same sixty characters, the same `-2`, `-3` when one is taken, the same
"course" or "path" when a title has no letter or digit.

**Consequence.** No existing slug moves, since a slug ending in a hyphen could never have
been saved. The three courses that hit this were created under a shorter title and
renamed, so their slugs are a few characters shorter than the rule would now give; a slug
is never recomputed on rename, and they stay as they are. Organisation addresses
(`suggestSlug`) already trimmed after their cut.

## 279 — Lesson text can be coloured by name, and its headings are sized to be headings

**Context.** Seventy-five courses moved in from another LMS and were compared with their
originals, side by side, as a learner sees them. Two differences were in how CoreLearn
sets text. Colour was gone: the originals mark warnings and field names in red or blue,
about four hundred times, and the API's cleaner (decision 079, `sanitizeRichText`) keeps
no `style` and no `class`, on purpose — a lesson that can style itself can dress up as
the interface. And headings barely read as headings: in a lesson an `<h2>` was 24px at
normal weight and an `<h3>` 18px medium, against 18px body text, so a section title was
the same size as the paragraph under it.

**Decision.** A run of text can carry a _tone_: `<span data-tone="red">`, with `red`,
`amber`, `green` or `blue` (`TEXT_TONES` in contracts). The name is all a lesson stores.
The theme decides the colour — `--tone-*`, a light and a dark value each, every one held
to 4.5:1 on the page and on cards by the theme's contrast test — and one base rule in
`theme.css` applies it wherever lesson text is shown. The cleaner allows `span` and
`data-tone` and nothing more: a tone it does not know, a tone on any other element, and a
span with no tone are removed and the words kept. The editor gets a mark of its own and
four swatches in the toolbar, rather than Tiptap's colour extension, which writes a
`style` attribute holding any colour at all.

Headings in a lesson are now 36px, 30px and 20px for `<h1>` to `<h3>`, all semibold, in
the player and in the editor alike, so the builder shows what the learner gets.

**Why not any colour.** A free colour is a `style` attribute, and brings back what 079
kept out: white text on a white page, text no one can read in the other theme, a lesson
in the app's own alert colours. Four names cover what authors use colour for — warning,
caution, good, note — and stay readable in both themes without the author thinking of it.

**Consequence.** Nothing stored changes; lessons without a tone are untouched, and their
headings simply get larger. `<span>` in stored HTML is new, so anything that reads lesson
HTML as text should read `textContent`, as the player's own helpers already do. Imported
lessons do not gain their colours by this alone: the import has to map each source colour
to a tone and save the lesson again.

## 280 — A lesson is one page; it splits only where its author splits it

**Context.** Decision 273 gave every video, recording, PDF and embed a screen of its own.
That reads well for a lesson built as "read this, watch this, read this". It does not for
a lesson written as a page — a procedure with a short clip under each step — and the
seventy-five courses brought in from another LMS are all written that way. One of them
became twenty-nine screens: a heading, Next, a forty-second clip, Next, two lines, Next.
Its original is one page that scrolls. Side by side, the owner's verdict was that taking a
course has to work the way the original does.

**Decision.** A lesson is one page, top to bottom, with its videos, recordings, PDFs and
embeds where the author put them. A new screen starts only at a Continue block
(`partsOf`). A screen that holds nothing but one video, recording, PDF or embed still
gets the layout 273 gave it — the frame as large as the window allows, the PDF viewer
under its file card — so a lesson that _is_ a video looks as it did.

What has to be watched is unchanged (268, 269): a screen lets the learner on once every
must-watch video and recording on it has been played far enough, and the lesson finishes
on its last screen once all of them have.

In the builder a lesson is still built a part at a time (276): a part is a video, a
recording, a PDF, an embed, or a run of everything else. Parts are now how a lesson is
written, not what a learner pages through. Each part after the first says whether it is
on the "Same screen" as the one before or "Starts a new screen", and the author can
change it; that is a Continue block before the part, which is still never shown as a
block. Two reading parts in a row are two parts only because a Continue is between them,
so the second always starts a screen. A PDF opens at the width it has, not at 100%.

**Why not a setting per lesson.** It would have kept every existing lesson as it was. But
it is a second way for the same blocks to behave, in the player, the builder and the API,
for a difference the author can already state where it matters: put a split there.

**Consequence.** Nothing stored changes. Lessons already published that mixed text with
videos or PDFs become one page for learners the moment this is released, in every
organisation; a learner part-way through one keeps their watch credit, which is kept by
block. The warning about a part that is only a divider is gone: between two videos on
one page, a divider is now shown.

## 281 — The lesson, not its heading, gets the window

**Context.** On a laptop at 125% scaling a lesson has about 690 pixels of height. The
player's header and footer take 140 of them, and the band that opens a part — the title
at up to 58px, with generous space above and below — took another 270. A one-page PDF
slide opened with its bottom third below the fold, inside a viewer that scrolls inside a
page that scrolls; a video on a screen of its own was 686 pixels wide on a 1528-pixel
screen. Full screen is not the answer for either: it hides Next, so the learner has to
find their way back out to go on.

**Decision.** The band is half the height: the title tops out at 40px, the opening
paragraph at 18px. A PDF on a screen of its own loses the band altogether for the
one-line heading a video has, with its file card beside it, and the viewer takes the
height the window has left. Until the learner zooms, the page's shape decides how it
opens: a page wider than tall (a slide) opens whole; a tall page opens at 100%, its
ordinary reading width, as it did before decision 280 — at the full width of the taller,
wider viewer it came out at 150% and more. One page has no thumbnail rail and no page turner. A video on its own
screen is sized from the room actually left over (15rem of chrome, not 19), and a video
among text is never wider than lets its whole frame sit between header and footer. A
video that ends in full screen leaves full screen, so Next is in front of the learner.

**Consequence.** Display only; nothing stored changes. The band's large title was part
of the look approved in 273; it is smaller everywhere, not just for imported courses.

## 282 — Dependencies with known advisories are upgraded, and CI fails on new ones

**Context.** The security review (COR-20, S-01 and S-08) found `next` 16.3.5 in both web
apps with three critical advisories (RCE through an SVG in the image optimiser, RCE in
`use cache`, RCE in `next/og`) and high ones (SSRF in the image optimiser, a Server
Actions DoS); `sharp` 0.35.4 under it; `zod` 4.6.5, which the API validates with, open to
memory exhaustion on oversized constrained collections. `pnpm audit --prod` reported 4
critical, 16 high, 20 moderate and 3 low, and nothing in CI looked. Nothing here uses
`next/image`, yet `/_next/image` was served by both apps, and Caddy forwards every path.

**Decision.** `next` and `@next/eslint-plugin-next` go to 16.4.6 (which brings `sharp`
0.35.6), `zod` to 4.6.7, Prisma to 7.10.1 and DOMPurify to 3.5.2, and the lockfile is
refreshed so transitive fixes come in. Three packages that a dependency pins at a
vulnerable version are lifted with `overrides`, each to the first fixed release of the
same major: `multer` (pinned by `@nestjs/platform-express`; we upload with busboy, but
it is loaded), `es-toolkit` (by `@nestjs/config`) and `fast-uri` (by `ajv`). Both
`next.config.ts` files set `images: { unoptimized: true }`, so the optimiser route is not
served at all, and an e2e test in each app checks it answers 404. CI runs
`pnpm audit --prod --audit-level high` before anything else is built. Two advisories are
ignored in `auditConfig.ignoreGhsas`, because neither can be reached: `effect`'s ReDoS in
`Schema.TemplateLiteral` (GHSA-7589-6fvf-x4pw), pinned by `@prisma/config`, which only
reads our own `prisma.config.ts`; and `mysql2` (GHSA-f763-mv98-7rv9), pinned by the
Prisma CLI, whose MySQL driver a PostgreSQL project never loads.

**Consequence.** The audit is down to two moderate advisories in `minimatch` under
typescript-eslint, lint tooling that never sees user input. A new high or critical
advisory now fails CI until it is fixed or added to the ignore list with a reason here.
Remove an override once its parent's own pin is past it. None of this reaches users until
a release is published.

## 283 — Inside an organisation, a permission is a button; the object decides

**Context.** A security review of v1.8.0 (COR-20, COR-22) found seven places where a
permission on the role list was taken to mean "every one of these" rather than "this
kind of thing". Any instructor could read or overwrite the answer key to any quiz, open
any course's builder copy with every lesson's content, download any learner's hand-in,
and read everybody's record. Any learner could read a draft course by its id and take a
quiz on a course they were not on, and be awarded its points; and instant feedback,
asked outside an attempt, would mark each option in turn. The reports screen's own CSV
export quoted cells but left a name such as `=HYPERLINK(…)` to run as a formula. None of
these crosses from one organisation into another.

**Decision.** The rule of decision 216, that an instructor's reach is the courses they
teach, is now asked of the object everywhere it was missing, through one helper
(`assertCanEditCourse`): the quiz editor's read and save, the builder's `GET
/courses/id/:id` (which also now needs a course permission), and — through `taughtBy`,
as marking already did — a hand-in's download. A quiz is taken only by somebody enrolled
on its course, or by somebody who may edit it, previewing. Checking an answer belongs to
the learner's own open attempt, and the first answer checked for a question is kept on it
and is the one that counts at submit; asking again returns the verdict on that answer.
CSV cells are written by one `csvCell`, now in `@corelearn/contracts`, by the server and
the browser alike; a name somebody gives themselves is trimmed and at most 80
characters.

**Two parts differ from the review's suggested fix.** The lesson rail, `GET
/courses/id/:id/outline`, is the learner's: it carries titles and statuses, no content,
so it keeps no course permission and instead refuses a draft to anybody who does not
build courses, as `bySlug` does (decision 204). And the people list stays open to an
instructor, because the Enrol dialog, Grading and the course-instructors field all pick
people from it, and enrolling somebody new on a course you teach is allowed (216). For
somebody there by `report:view` alone it is a directory — name, email, role, status —
with custom fields, last active and preferences held back, reading as a new invitation
has them, since the contract has no "not yours to see". A person's full record, `GET
/users/:id`, is for people management (`user:edit`) only; an instructor's view of their
learners is the reports, already limited to what they teach.

**Consequence.** An instructor who opens another instructor's course or quiz in the
builder now gets a refusal instead of the editor. The webapp and the mock client send the
attempt with every instant-feedback check. Locked lesson content and the hidden reports
export are COR-6's and are not changed here.

---

## 284 — CI fails when schema.prisma and the migrations disagree

**Context.** The tests build the Prisma client from `schema.prisma`, and the server builds
its database from the migrations alone. Nothing compared the two, so a model changed
without a migration passed CI and then broke in production, and a hand-edited migration
could leave the schema describing a database that does not exist.

**Decision.** CI's check job, once the database action has run every migration, runs
`prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`
in `packages/database`, and fails if there is any difference, printing the missing
migration as SQL. It compares the database the migrations built rather than
`--from-migrations`, which in Prisma 7 needs a separate shadow database in the config:
the database is already there, built exactly the way the server builds it.

**Consequence.** The partial index `certificates_tenant_user_live_idx` (migration
20260923144850), which the schema cannot state, is not reported: `migrate diff` leaves
indexes it cannot express alone. A comment on `model Certificate` says it is there and
must not be "fixed" by declaring an index. Today the check passes on `main`: there is
no drift. With a field added to the schema and no migration it exits 2 and prints the
`ALTER TABLE` that is missing.

## 289 — The publish checklist opens a lesson at the block still to fill in

**Context.** "Finish this lesson" on the publish checklist opened the lesson at the top.
On a long page the author then had to hunt for the one part still holding its starter
words, which the checklist knew about but did not say (COR-2, finding C10).

**Decision.** An `EMPTY_UNIT` issue carries `blockId`, the first block still unfinished
(`firstUnfinishedBlock`, the same test as `isPlaceholderBlock`). The checklist's button
opens `?lesson=<id>&block=<block>`, and the page editor treats that block as one just
added: scrolled to the middle of the window and outlined. A `block` the lesson does not
have, or one asked for on a view other than the page, is ignored and the lesson opens at
the top. Starter words in a new list point, an image's description and an embed's
address are placeholders rather than stored text, and a new rating question stores no
words for its ends; stored content from before is left as it is, and the check still
calls those blocks unfinished.

"Another point", which Add a point has stored for a long time, is not starter text to the
check and stays shown as the words it is in the builder, as on `main`. Unit readiness
uses the same test to decide which lessons learners see, so counting it would hide live,
published lessons that still hold it, without telling anyone. Showing it as a placeholder
while the check lets it through would let an author publish words they never saw. Having
Add a point store a stand-in the check does count is a follow-up.

**Consequence.** `blockId` is optional on `PublishIssue`, so an older client ignores it.
The address can be shared or reloaded and lands on the same block.

---

## 286 — A failed add says why, and the catalog offers no button that can only fail

**Context.** Three places where the screen and the API disagreed without saying so.
Adding a lesson, quiz or module that failed left nothing but the Add button back as it
was: `useAddUnit` kept the error and no caller showed it, and neither Add button showed
a failed module. The catalog offered "Add to my learning" in an organisation that had
turned self-enrolment off, and every press was refused. And the mock, which the webapp
is built and tested against, let anybody join any course and brought every reactivated
person back as Active, so neither difference showed until it was live.

**Decision.** Each Add control shows its own failure, beside it, as the outline's other
actions already did. The catalog shows no join button unless the organisation's setting
is known and on; with it off, the page says that the administrator enrols people. The
mock's `selfEnrol` checks what the API checks, in the API's order: the setting, then a
published catalog course. Its `reactivate` brings somebody who never signed in back as
Invited, as the API does for somebody who never set a password; the mock keeps no
passwords, so never having signed in stands in. The mock has no seat limit, so seats
are still not checked there.

**Consequence.** Display and mock only; nothing stored changes. A course page reached
from the catalog still opens with self-enrolment off; it only loses the button.

## 287 — An upload still running is part of the lesson it is for

**Context.** A video goes up the moment it is chosen and can take minutes, and nothing
around it knew. Save stayed on and saved the lesson without the video, or with the
placeholder; opening another lesson, or Discard, gave no warning and dropped the upload
with the fields it sat in; and when the upload did finish it wrote the block back as it
was when the file was chosen — the callback had closed over that copy — over anything
typed since. TanStack Query also drops `mutate`'s callbacks once the component that
called it has moved on.

**Decision.** An upload control reports itself to the lesson editor while it runs
(`useReportUpload`), and the editor counts a running upload as unsaved: the builder asks
before leaving, the browser before closing. Save is off, Discard is off, and the line
above them says a file is still uploading and to wait or cancel it; saving from the
builder's "save before leaving" is refused with the same words rather than saving the
lesson as it stands. When the upload finishes, its address goes to the `onUploaded` of
the latest render, through `mutateAsync`, so it lands on the block as it is now. Built
on decision 282, which stopped the player's length reading marking a saved video lesson
unsaved.

**Consequence.** Display only; nothing stored changes. "Throw them away" in the builder's
dialog still means it, and stops the upload with the lesson's other changes. Covered end
to end (`builder-upload.spec.ts`), as the webapp's screens are.

## 290 — Wrong passwords are counted per address as well as per IP

**Context.** Sign-in was limited to five attempts a minute per IP, held in memory in the
API process (COR-20 S-09). Somebody sending from many addresses could keep guessing one
account's password well past that.

**Decision.** `SignInFailures` counts wrong passwords per email address, registered or
not: ten in fifteen minutes, and that address is refused with a 429 until the oldest of
them is fifteen minutes old. The check runs before any password is checked, and the same
for an address with no account, so the refusal says nothing about who has one. A right
password clears the count. Signing in at an organisation's address and at the bare
domain share the one count. The per-IP limit stays as it was.

**Consequence.** Anybody who knows an address can keep it refused for fifteen minutes at
a time by getting its password wrong. The person can still reset their password, which
is not counted. Like the throttler, the count is held in memory, one per API process:
production runs one. Before it runs more than one, both move to a shared store such as
Redis. That is not built.

**Amended after review (COR-47).** Checking the count before the password and adding to
it afterwards let tries sent together all pass the check while the first was still being
hashed. Now each try is counted in the same step as the check, before the password is
looked at, and a right password clears the count, so ten is ten however the tries
arrive. A completed password reset also clears the count. The 429 tells people to reset,
and a reset is the way out for somebody whose address a stranger is keeping refused.

## 291 — Production refuses the development session secret

**Context.** `.env.example`'s `SESSION_SECRET` is 60 characters and public. The check
was on length alone, so a production server could start with it, and anybody who had
read the repository could sign session cookies (COR-20 S-10).

**Decision.** With `NODE_ENV=production`, a `SESSION_SECRET` that starts with `dev-only`
stops the API at start-up and says how to make a real one. Development and test still
accept it.

**Consequence.** `deploy/.env.example` leaves the secret empty, so an installation set up
from it is not affected. One that copied the root `.env.example` will not start until it
has a secret of its own.

## 292 — An asset path is one slash, then not another

**Context.** `AssetPathSchema` accepted anything that started with `/`, including
`//other-host/x`, which a browser reads as another site's address (COR-20 S-11).

**Decision.** A path starts with one `/` followed by anything except a second `/` or a
`\`, since browsers read `/\host` the same way. Full `http(s)://` URLs are accepted as
before.

**Consequence.** The schema checks cover images, lesson files and video addresses, on
the way in and in responses. Bundled samples (`/samples/…`) and the API's file paths each
start with a single `/`, so none of them changes. A stored value that starts with `//`
would now fail its response check. None is expected, because the old check let one
through only when somebody typed it.

**Amended after review (COR-47).** Browsers delete tabs and newlines from a URL before
reading it, so `/\t/host/x` reached them as `//host/x`. A path may now contain no control
character at all (`\x00` to `\x1f`, and `\x7f`). A plain space is still allowed, because
browsers keep it and it cannot turn a path into an address.

## 293 — A query parameter is read through a schema, even a single one

**Context.** The console's address check read `?slug` with a raw `@Query("slug")`.
`?slug=a&slug=b` reaches that as an array, and the check answered with a 500 (COR-22
F15).

**Decision.** It is read through `zodQuery`, as every other query is. A repeated `slug`
is a 422.

## 294 — Storage and published-course limits queue as the seat limit does

**Context.** The seat limit takes an advisory lock before it counts (`seatsOf`). The
published-course and storage limits did not. Two publishes at once could each see the
last place, and two uploads finishing together were each checked against a total from
before either arrived (COR-22 F13). Certificate templates could also still be made and
changed with certificates switched off (F14).

**Decision.** Each limit has its own transaction-scoped advisory lock, keyed by limit and
organisation (`queueFor` in `limits.ts`). `assertCanPublish` takes it before counting.
An upload counts the storage again, under the lock, when its size is known, and sets
its size in the same transaction. The check made before the bytes arrive stays, so a
full organisation is still told before it uploads. Making or changing a certificate
template asks `assertFeature(…, "certificates")`, like the other features.

**Consequence.** Uploads that finish at the same moment for one organisation settle one
after the other, which costs a few milliseconds each. An invitation never waits for an
upload, since the locks are separate.

## 295 — The design-system pages do not exist in production

**Context.** `/dev/kitchen-sink`, `/dev/type` and `/dev/data` were in production builds,
open without signing in. The README said they existed only in development (COR-22 F16).

**Decision.** `app/dev/layout.tsx` calls `notFound()` when `NODE_ENV` is `production`,
and `/dev` is no longer on the list of pages that need no session.

**Consequence.** In development, the pages need a sign-in like everything else.

## 296 — Without Postgres, the API's tests say so once, and each file fails once

**Context.** With no database, every API integration file failed twice: once
connecting, and again in `afterAll`, which called `close()` on an app that was never
made. The second error buried the first, and neither said what was missing (COR-19
F10).

**Decision.** Teardown is `app?.close()` and `fixture?.cleanUp()`. A Vitest global
setup (`src/test/database-check.ts`) tries `DATABASE_URL`'s host and port before any
file runs. If nothing answers, it prints "Start it: pnpm db:up && pnpm db:setup". It
does not stop the run: unit tests need no database. The integration tests still fail
rather than skip.

## 297 — Flaky end-to-end tests are listed in the job summary

**Context.** CI retries a failed Playwright test twice. A test that passes on a retry
is green, so a test going flaky was visible only to somebody who opened the HTML report
(COR-19 F8).

**Decision.** In CI, Playwright also writes a JSON report. `e2e/flaky-summary.mjs`
reads it and puts the flaky count and the list of flaky tests in each e2e job's summary,
with a warning on each one. It never fails the job.

**Consequence.** `failOnFlakyTests` is the next step, once the count has stayed at
zero for a while. It is not on yet: PROGRESS.md still lists a flaky colour-contrast check
on Reports (M20), and with it on, that one test would fail the run.

## 298 — Coverage is measured in CI, and reported, not enforced

**Context.** Nobody could say how much of the code the tests reach (COR-19 F9).

**Decision.** `@vitest/coverage-v8`, at vitest's version, in every package that runs
Vitest. The `check` job runs the tests with coverage on, posts each package's line,
branch and function totals to the job summary (`scripts/coverage-summary.mjs`), and
uploads the HTML reports as the `coverage` artifact. There is no threshold.

**Consequence.** Local `pnpm test` is unchanged and writes no coverage. A threshold can
come later, once there is a baseline to set it from.

## 299 — The server deploys the newest tag that has images, not the newest tag

**Context.** `deploy.sh` took the newest `vX.Y.Z` tag in the repository as the release
to deploy. Images are only tagged `X.Y.Z` for a published release that is not a
pre-release, so a tag pushed on its own, a pre-release or a release whose Images
workflow failed never gets them. The server then waited 45 minutes for images that were
never coming and after that failed every five minutes, and a hotfix published as a lower
version behind that tag was never deployed at all.

**Decision.** From the newest tag down, the server asks the registry
(`docker manifest inspect`, without pulling) whether all five of a tag's images are
published, and takes the first that has them. The ones it skips are named in the log.
Nothing at or below the release that runs is asked about. "Not found" means skip;
any other answer from the registry stops the run, so a registry outage never makes
the server skip a good release. A release named by hand is not asked about, as before.

**Consequence.** A stray tag still takes its version number: the next release has to
be newer than it. docs/DEPLOY.md says never to push a bare tag and how to delete one.
`deploy/test/deploy.test.sh` (in CI's check job) runs `deploy.sh --check` with fake
`git` and `docker`. The change reaches production only when the server's checkout is
on a release that contains it: deploy.sh runs from that checkout.

## 285 — The database refusing a request is the person's 409 or 404, not our 500

**Context.** A Prisma error that no service caught left as a 500, "Something went wrong
on our side". Two of them are not our side going wrong: P2002, a unique index refusing
a second row that two requests raced to create, and P2025, a row deleted between being
read and being written. Only three console services translated P2002 themselves, each
for its own field. Two quick presses of Start on a quiz hit exactly this: both counted
the same attempts taken, both asked for the next number, and the loser got a 500.

**Decision.** `ApiErrorFilter` maps P2002 to 409 `CONFLICT` and P2025 to 404 `NOT_FOUND`,
with a plain message and without the database's text; every other Prisma error is still
a logged 500. The three console services keep their own handling, because they name the
field that was taken ("Another organisation has taken that address"), which the filter
cannot. Starting a quiz goes further: when the unique index refuses the second of two presses
that overlap, that press gets back the open attempt the first one started, so it
neither fails nor spends an attempt. A second press that arrives after the first has
committed still counts one attempt taken and opens the next one, as it did before;
returning an open attempt from Start in that case would be a behaviour change of its
own and is not made here.

**Consequence.** No schema change. Responses that were 500s for these two cases are now
409 or 404, which the webapp already shows as their message.

## 300 — A release is deployed only if its commit passed CI on main

**Context.** Publishing a release ran only the Images workflow, which builds the images
and checks that they start; it runs no lint, unit, integration or end-to-end test. CI runs
on pushes to `main` and on pull requests, and nothing linked the two. A release on a
commit whose CI failed, was still running, or never ran (a tag on a branch) was deployed
to production within five minutes of being published.

**Decision.** The Images workflow, for a release, first runs a job of its own,
`.github/scripts/release-gate.sh`, before anything is built. Through the GitHub API it
requires the release's commit to be on `main` (`compare` says identical or behind), and
CI's newest run for that commit, on a push to `main`, to have concluded `success`. A run
still going is waited for, up to 50 minutes, because a release is often published
straight after a merge. If the gate fails, the image job does not run, so no image gets
the version and the server never deploys it (decision 299 makes the server skip such a
tag rather than wait for it).

**Why not `workflow_run` or a required check on the tag.** Starting Images from CI's
completion would lose the release event's tag and pre-release flag, and GitHub's required
checks apply to branches, not to releases.

**Consequence.** A release takes as long as CI on its commit, at worst, before it ships.
A flaky failure on `main` blocks releasing that commit until CI is re-run there.
`.github/scripts/release-gate.test.sh`, in CI's check job, runs the gate against a fake
`gh`. Branch protection on `main` (COR-28 F2) is the other half: it keeps an untested
commit off `main` in the first place.

**What it does not cover.** GitHub runs a release's workflow from the tagged commit
itself. A release on a commit from before this change, or on a branch that edits or
drops the gate, builds and publishes its version with no gate at all. Two things close
that, and neither is done here: a tag ruleset that lets only the owner create `v*`
tags, and the server checking for itself that a tag's commit is on `main` before
deploying it (`git merge-base --is-ancestor`), since the server's copy of `deploy.sh`
cannot be swapped by a release.

## 301 — A migration that drops or renames fails its pull request, unless labelled

**Context.** A rollback puts the previous release back against the newer schema: the
server never undoes a migration (decision 226). The previous release breaks if a new
migration dropped or renamed a table or column it reads. docs/DEPLOY.md asked for
backward-compatible migrations, but nothing checked.

**Decision.** A Migrations workflow runs on every pull request that touches
`packages/database/prisma/migrations/`. It checks only the `migration.sql` files the pull
request adds or changes, with SQL comments taken out, for `DROP COLUMN`, `DROP TABLE`,
`RENAME` (of a table, a column or an enum value; renaming an index is harmless and
allowed), `SET NOT NULL`, and `ADD COLUMN … NOT NULL` with no `DEFAULT` (the previous
release inserts rows without it), and fails on any of them, pointing at the line. A pull request labelled
`migration-not-rollback-safe` passes, with the lines as warnings: that is for a drop the
previous release never reads, and the pull request has to say so. The workflow is
separate from CI so that adding the label re-runs only this check.

**Consequence.** Dropping something takes two releases: one that stops using it, then
one that drops it. Migration 20261125120000, which dropped `email_from_name`, is the kind
of change this stops; it is already released and is not checked again. A drop written
inside a `/* */` comment or a string would be reported too; a label settles it. Other
changes that can break the previous release (changing a column's type, dropping a
function it calls) are not checked yet. The label has to exist in the repository before
anyone can use it.

## 288 — The demo and the server run one set of completion and page rules

**Context.** Four rules were written twice, once in the API and once in the mock that
the demo and the end-to-end suite run on, and the copies had drifted (COR-22 F08). The
mock's rollup ignored a course's completion rule, so a course that also wants its
quizzes passed was "Completed" in the demo the moment every lesson was, while the server
held it at 99%. The mock checked only a page's content type, so a page with two blocks
sharing an id, or a practice question whose answer is not an option, saved in the demo
and was refused by the API. Its publish checklist was its own: it blocked a written
summary under twenty characters, which the API allows, and let a quiz question with no
right answer through, which the API refuses. Outline planning's checks were copied by
hand. COR-9 is about to add a third completion rule, which would have had to be written
twice again.

**Decision.** The rules are pure functions in `packages/contracts`, as the lesson locks
already were (`completion.ts`), and both sides call them:

- `rollUpEnrollment` (`rollup.ts`): progress, minutes and lessons left, status, and
  whether the course is finished under its rule. The caller reads the rows (only the
  lessons learners can see, DECISIONS 233) and writes the answer back.
- `findPageProblem` (`page-rules.ts`): repeated block ids, unplayable videos and
  practice questions with no possible right answer. Whether an uploaded file is this
  organisation's needs the database, so the caller passes that check in and it runs in
  the order it always did. The mock passes none; its files are not an organisation's.
- `publishIssues` and the per-lesson readiness rules (`publish.ts`), which the API's
  `unit-readiness.ts` used to hold. They read a quiz question as the database stores it,
  because a question that will not parse is the one to report; `questionRowOf` turns
  the mock's parsed questions into that shape. The block an unfinished lesson's issue
  names (DECISIONS 289) comes from the same function, `unfinishedBlockOf`.
- `checkOutlinePlan` (`outline.ts`): a plan names only this course's modules and
  lessons, each once. Making the changes stays with each side.

The API's behaviour does not change: its messages, the order of its checks and its
queries are the same, and its tests pass unchanged.

**Consequence.** The mock changes where it disagreed with the API: its checklist is the
API's; an enrolment's bar shows 1% after the first lesson and 99%, not 100%, while a
quiz still has to be passed; a finished enrolment stays finished when a lesson is added,
and a reset clears the completion date as the API's does. One difference is left: the
API leaves lessons still being written out of an enrolment's count (DECISIONS 233), and
the mock, which also still shows them to learners, counts them. A new completion rule
(COR-9) is added once, in `rollUpEnrollment`.

## 302 — Templates, chosen lessons, one completion sentence, and publish that assigns

**Context.** Phase 2 of the course creation redesign (COR-9, from the COR-2 plan the
owner approved on 2026-12-23) needs four things from the API: a course started from a
template, a way for a course to ask for only some of its lessons, one plain sentence for
how a course is completed that the builder and the learner's course home (COR-5) both
show, and publishing that can give the course to people at the same time. The owner's
rule for every phase: someone who has never used CoreLearn can make and publish a first
course without learning anything first. And, on COR-2, edits to a published course go
live as they save (Q2, option A), so nothing here holds a draft of a live course.

**Decision.**

- **Templates are an outline and three settings, in the contracts.**
  `COURSE_TEMPLATES` (`course-templates.ts`) is the registry the API and the mock both
  build from. `POST /courses/from-template` makes the course, its modules and lessons and
  its settings in one transaction, as an ordinary draft: the lessons are the usual
  unfinished stand-ins, so the publish checklist still asks for each to be written. Two
  templates: **Self-paced course** (today's defaults and a final quiz, which is a lesson
  like the rest: finishing it is passing it) and **Onboarding programme** (lessons in
  order, due in 14 days, and a learning path with the course as its first step for the
  path builder to take on from; only for somebody with `path:manage`, otherwise
  `pathId` is null). The category is the template's unless the author gives one, so a
  template adds no question. Policy to sign and Live training join the registry once
  COR-3's features exist; they are not offered before then, not even greyed out. The
  route is `/courses/from-template` rather than the plan's `/authoring/courses/…`,
  because every course-level route lives under `/courses`. `CreateCourseRequest`'s old
  `templateId` stays, ignored, so no caller breaks.
- **Chosen lessons is a third rule and a per-lesson flag.** `CompletionRule.CHOSEN_UNITS`
  (an enum value, so a migration) and `Unit.countsTowardCompletion`, true by default (a
  column, in the same additive migration). Every existing course keeps its rule and every
  existing lesson counts, which is what each meant before there was a choice; no other
  rule reads the flag. A flag on the lesson rather than a list on the course, so a deleted
  lesson leaves nothing behind. `countedUnits` decides what a course asks for:
  `rollUpEnrollment` measures the bar, the lessons left and the minutes left against the
  chosen lessons only, counts time on any lesson toward the weekly goal, and still sends
  Continue to the first lesson not done in outline order, as the API's `nextUnit` does.
  A course with every lesson unticked asks for all of them rather than being finished by
  enrolling on it, so this needs no new checklist item. Changing the rule or a lesson's
  flag rolls up everybody on the course, as any rule change already did.
- **One sentence, `completionSentence`** (`completion-sentence.ts`), from the rule, the
  lessons learners see, whether there is a certificate and the due period: "Learners
  finish this course when they complete all 6 lessons. They get a certificate when they
  do. It's due 2 weeks after someone is assigned it." The learner's version speaks to
  them ("You finish…") and leaves out the due period, because their course home has their
  real date. Chosen lessons are named up to four ("complete "Welcome" and "Final quiz". The
  other lesson is optional.") and counted beyond. No rule's name appears in it.
- **Publish takes an optional `{ assign }`** of people, groups and a due date, and returns
  `{ course, enrolledCount, emailCount }`. The enrolment is the wizard's own —
  `EnrollmentsService.enrolIn`, which `create` now calls too — inside publishing's
  transaction, so the course goes live and the people are on it, or neither: an assignment
  naming nobody refuses the publish as well. Its rules, its activity events and its "you
  have been assigned" email are the wizard's, through `NotifyService` and the queue, so the
  email goes where every other one does: Mailpit locally, the memory transport in tests.
  `emailCount` is the new enrolments of active people who have not switched that email
  off, which is the notifier's rule. Assigning needs `enrollment:manage`, as the wizard
  does. Given to people when it is already published, it only enrols and does not ask the
  checklist again: a lesson still being written is hidden from learners (DECISIONS 233)
  and should not stop anybody being given the rest. A plain publish of a published course
  is what it was.

**Consequence.** `ApiClient.courses.publish` returns a `PublishResult` rather than a
`Course`; nothing read the old result. The screens — the template picker, the lesson's
tick, the sentence, and the assign step of Publish — are the UI task's. A third and fourth
template are a registry entry each.

## 303 — A course can be started from a Word document or a PDF, without AI

**Context.** Phase 3 of the approved course creation plan (COR-2, revision 4, section 9;
task COR-11) adds "Import a document" to the start screen. Without AI, a Word file is split
at its headings into modules and lessons and a PDF becomes one lesson that shows it. The
result has to be an ordinary draft course, and nothing new may be required on the way to
a first course. Reading .docx needs a server dependency, and it parses files from outside
in the API's own process.

**Decision.** `POST /courses/import` takes one file as `multipart/form-data` (part `file`,
like an upload), with an optional `title` and `category` in the query. It needs
`course:create`, is throttled to 10 a minute, and returns `{ course, imagesLeftOut,
tablesAsText }`. The course is a draft and assigned-only, taught by whoever imported it,
in category "General" unless another is given, the same as `POST /courses`. Modules,
lessons and course are made in one transaction, so a document arrives whole or not at
all.

- **The reader is mammoth** (1.13.1, BSD-2-Clause, maintained, released December 2026).
  It reads a .docx by what each paragraph _is_: Heading 1–6 become `<h1>`–`<h6>`, lists
  become lists and bold stays bold, while fonts and colours are dropped. The split needs
  exactly that. Its options are fixed rather than left to defaults: no reading files
  outside the document (`externalFileAccess: false`, against linked pictures pointing at
  the server's disk), no style map from inside the document (`includeEmbeddedStyleMap:
false`), and pictures are never unpacked. Each picture is counted and dropped, because an
  image block needs a description that documents rarely have.
- **The archive is opened before mammoth sees it** (`zip-guard.ts`). A .docx is a zip, and
  the size a zip claims for its files can be a lie. Every `.xml` and `.rels` part is
  inflated by Node's zlib with a hard output cap: 25MB of XML in total and 2,000 files at
  most. Encrypted, Zip64 and malformed archives are refused with a sentence. Pictures are
  not inflated, because nothing reads them. The upload itself is capped at 20MB and held in
  memory only while it is read; the .docx is not kept.
- **The split** (`split.ts`). The course's name is the Title paragraph if there is one.
  Otherwise, if the shallowest heading appears once and comes first, that heading names
  the course. Failing both, the file's name is used. With two or more heading levels left,
  the shallowest makes modules, the next makes lessons, and deeper headings stay inside
  their lesson. With one level, each heading is a lesson in "Module 1". With none, the
  whole document is one lesson. Nothing is dropped. Text before the first heading becomes
  "Introduction". Text between a module heading and its first lesson becomes a lesson
  named after the module. A heading with nothing under it gets the stand-in text the
  publish check already flags. A table becomes a line per row, its cells joined by " · ",
  because the editor has no tables. Links into the document itself (footnote markers) are
  unwrapped. Each lesson is one Text block, and its HTML goes through
  `sanitizeRichText` (DECISIONS 171) and then through the same page check and cleaning as
  a saved lesson. The planner's limits apply: 50 modules, and 100 lessons a module.
- **A PDF is kept as a lesson PDF** through `FilesService.keep`, which is the second half
  of `upload` taken out for this. The same storage limit, organisation check and daily
  sweep apply (DECISIONS 189, 294). Its pages are counted as the bytes stream past
  (`/Type /Page` marks), so a 50MB PDF is never held in memory. A PDF that packs its
  objects into compressed streams counts as 1. The viewer reads the real count when it
  opens the file, and the author can correct it.
- **The demo** imports a PDF the same way and refuses a Word document with a sentence,
  because the browser has no .docx reader. Carrying mammoth's browser build into the
  webapp for the demo alone was not worth it.

**Consequence.** Pictures, text boxes' layout, tables as tables, comments and tracked
changes do not survive an import. The response's counts let the builder say so. PowerPoint
is later, as the plan says. A PDF's text is not read, so a PDF is never split. Phase 4's
AI import would improve this path rather than replace it. Parsing untrusted documents in
the API process is the risk this adds. The archive guard, the fixed reader options and the
sanitiser are the mitigations, and Sage was asked for a security review before merge.
Reading runs on the API's event loop, so a large document holds other requests up for as
long as it takes; the XML cap and the throttle bound that, and moving the reading to a
worker thread is the next step if it shows.
Footnotes come out at the end of the last lesson rather than beside their markers.

## 304 — A lesson opens asking how to start it, Add is grouped, and blocks are a bar

**Context.** The owner sent five pictures of TalentLMS's course screen and asked for the
same in CoreLearn (COR-56): an Add menu in groups with the lesson builder at the top, a
new lesson that opens on "Start from scratch", "Import from document", "Generate with AI"
and "Use a template", and, from scratch, an empty page with a row of round block buttons
along the bottom. CoreLearn already had nearly every block in the last picture (213); what
it lacked was that way in. Since 276 a new lesson opened asking "What does this lesson
start with?", five kinds of first part, and a block was added from menus inside the
lesson. Asked on the task, the owner chose to leave AI out for now, and named the lesson
builder "CoreTalentCraft".

**Decision.**

- **Add is grouped.** CoreTalentCraft is at the top, then three groups that open beside
  the menu: "Standard content" (Reading, Video, PDF, Audio, Embed), "Learning
  activities" (Quiz, Assignment, Survey) and "More" (Module, and Plan the outline). "Add
  to this module" in the outline has the same choices without "More". Each choice keeps
  its line of explanation.
- **Standard content is a lesson that starts as one thing.** Picking Video makes a lesson
  whose page is one video block and opens on it. It is still a page (213), so anything
  can be added under it. This takes back one consequence of 276, "a lesson's kind can no
  longer be picked from the Add menu": the commonest lesson there is, a video, was a
  click further away than it needed to be. A Reading opens straight in its editor.
- **A new lesson asks how to start, not what it starts with.** "How do you want to start
  this lesson?" offers Start from scratch and Use a template. Only what works is offered:
  a choice that cannot be taken is not shown, not even greyed out (302). So "Generate with
  AI" is absent, by the owner's choice, and "Import from document" is absent until a
  document can be read into one lesson: 303 reads a document into a whole course, which
  belongs on the course's start screen and not on a lesson's.
- **From scratch is an empty page.** The lesson still holds the one stand-in text block
  every new lesson is made with, because a page with no blocks cannot be saved; the
  editor only keeps it out of sight until the first block is picked, which replaces it.
  Nothing is saved by choosing, and Discard brings the question back.
- **A template is a list of blocks, in the builder.** Six of them
  (`lesson-templates.ts`): Explain one idea, Video with a check, Step-by-step guide,
  Policy or reference, Words to learn, Tour of a product or place. Picking one fills the
  lesson's draft with the blocks Add makes (`newBlock`), still holding their stand-in
  words and empty files, so the publish checklist asks for each and a template cannot be
  published as it came. The headings between them are real text. The API never hears of
  templates and nothing records which one a lesson came from, so there is no migration
  and no new endpoint. A course's templates are in the contracts because the API builds
  from them (302); these are not, because it does not.
- **Every block is on a bar at the bottom of the lesson.** Fourteen round buttons in the
  lesson's sticky footer, one for each kind of block except Continue (which is a part's
  new screen, made by "Split here"). Each adds its block at the end of the lesson and
  brings it into view. The parts are worked out from the blocks as before (276), so text
  added under a video becomes a reading part and a video is a part of its own. The
  buttons inside the lesson still put something in the middle. The buttons are icons with
  their names as tooltips, because fourteen words do not fit on one line; each has its
  name for a screen reader, and the bar scrolls sideways on a narrow screen.
- **The name is written once.** `LESSON_BUILDER_NAME` in `unit-icons.ts` is what the top
  of Add and the start screen show. What it makes is called a lesson everywhere else,
  the outline and the learner's side included, and a new one is still titled "New
  lesson". "TalentCraft" is TalentLMS's name for its own editor, so a name that contains
  it may be one they object to; that is the owner's call, and changing it is one line.
  None of TalentLMS's pictures or wording is used.

**Consequence.** A video lesson is two clicks from Add and needs no save before its
upload. The start question has two answers today and room for two more. The old question,
"What does this lesson start with?", is gone, and with it `StarterPicker`; its five
answers are the Standard content group, and all of them are on the bar. The
instructor course's builder lessons and the explainer video's builder scenes, which 276
already left describing older screens, are one step further behind.

## 305 — A lesson can be started from a Word document or a PDF

**Context.** 304 left "Import from document" off the lesson's start screen, because the
only reader (303) turns a document into a whole course. The owner's pictures show it as
one of the ways to start a lesson (COR-56), and 303 is now merged. Two things had to be
settled: what a document becomes inside one lesson, and when it is saved.

**Decision.** `POST /units/import` takes one file as `multipart/form-data` (part `file`),
exactly as `POST /courses/import` does, and answers with `{ title, estimatedMinutes,
content, imagesLeftOut, tablesAsText }`. `content` is a page. Nothing is written to any
lesson.

- **It answers with a page and saves nothing.** A template fills the lesson's draft and
  the author saves it (304); a document does the same. So the endpoint is not told which
  lesson it is for, the author sees the document before it is theirs, Discard puts the
  question back, and Save is the ordinary `PATCH /units/:id`, which checks and cleans the
  page again like any other. It needs `course:edit` or `course:create`, as making a
  lesson does, and is throttled to 10 a minute like a course's import.
- **The same reader, taken out to be shared.** `received-document.ts` is the first half
  of 303's service: the file's name and first bytes checked, a .docx read in memory
  behind the archive guard, a PDF kept through `FilesService.keep` with its pages
  counted. `CourseImportService` and the new `LessonImportService` both start there, so
  the limits (20MB and 50MB), the refusals and their sentences are one set. Only the
  sentence for a wrong kind of file says "lesson" in place of "course".
- **A Word document is divided at its shallowest heading** (`splitLesson` in `split.ts`).
  The lesson's title is found as a course's is: the Title paragraph, or a lone first
  heading, or the file's name. Then each heading of the shallowest level left starts a
  text block and stays at the top of it as a heading, because a block has no title of its
  own. Deeper headings stay inside their block. Text before the first heading is a block,
  and a document with no headings is one block. Each block goes through
  `sanitizeRichText`. A block left with no words, which is a picture on its own, is
  dropped, and a document left with no blocks is refused with a sentence. Tables and
  pictures are treated as in 303, and the counts come back.
- **At most 40 blocks** (`IMPORT_MAX_LESSON_BLOCKS`). Each text block is an editor of its
  own, so a document with two hundred headings would open as two hundred editors. Past
  the limit the rest of the document stays together in the last block. Nothing is
  dropped.
- **A PDF is one PDF block**, kept as a lesson PDF. It is the one thing this keeps before
  the lesson is saved, as any upload is, and the daily sweep takes it if the lesson never
  is (189, 294).
- **The title is the document's unless the author has typed one.** A lesson still called
  "New lesson" takes the document's title; one somebody has named keeps its name. The
  reading time is set from the words, or from the PDF's pages.
- **The start screen has three ways.** "Import from document" sits between Start from
  scratch and Use a template. It opens a screen with one button, the two limits said
  under it, a progress bar with Cancel while the file goes and is read, and the refusal
  as a sentence. The name and size are checked in the browser first, in the API's own
  words, to save the wait. Once the document is in, a line above the lesson says so, what
  was left out, and that it is not saved yet; it goes on Save or Discard. Save and leaving
  wait for an import as they do for an upload.
- **The demo** reads a PDF and refuses a Word document with a sentence, as in 303.

**Consequence.** A lesson written in Word is in CoreLearn from the start screen, and editable
block by block. What 303 cannot carry, this cannot either: pictures are left out, tables
become lines of text, and a PDF's text is not read. A document can only start a lesson,
not be added to one that is already written; that would need the page to be merged, and
nobody has asked. An import that is discarded leaves a PDF in storage until the sweep.
The endpoint parses documents from outside in the API process, as 303 does, behind the
same guard, reader options and sanitiser, so it adds a second way in to the same risk and
no new one. "Generate with AI" is still left out, by the owner's choice.

---

## 306 — Starting a lesson keeps focus, the bar is one Tab stop, and its names show on touch

**Context.** 304 was reviewed for design and accessibility (COR-57) and merged before the
review's points were fixed. Four mattered. Start from scratch and picking a template took
away the button that had focus, and a keyboard was left at the top of the page. The bar of
blocks said it was a toolbar but was fourteen Tab stops, all before Save. Its names were
tooltips, which a finger cannot open. And a lesson started with a text block, saved before
a word was written, was the same as one nobody had started, so it asked how to start again.

**Decision.**

- **Focus goes to what took the button's place.** The first part's heading after a
  template, "Nothing in this lesson yet" after Start from scratch, and the start question
  when Discard brings it back. Only on the change: opening a lesson does not move focus.
- **The bar is one Tab stop.** Left, Right, Home and End move along it. `toolbar.tsx` in
  the UI package is Radix's toolbar, already installed with the rest of Radix.
- **Its names are written on a touchscreen or a phone's width.** A `touch` variant in
  `globals.css`: a coarse pointer, or narrower than 48rem. With a mouse on a wide screen
  they stay tooltips, because fourteen names do not fit on one line.
- **An unwritten text block the author chose is marked in its text.** It is saved as the
  stand-in sentence and an empty paragraph, which is not what a new lesson is made with,
  so the lesson counts as started. The review suggested leaving the text empty. That would
  have let the lesson be published with nothing in it: the publish check looks for the
  sentence, not for empty text. Making it look for empty text was turned down too, because
  the same rule hides a lesson of a live course from its learners (233), and could hide
  lessons that are there today.
- **On a phone, a group of Add opens over the menu.** Beside it there is no room, and it
  opened off the edge of the screen.

**Consequence.** Nothing changes in the API, the contracts or the database. An untouched
text block saved by an older version still asks once more, until it is saved again. A
lesson from scratch that is only renamed still asks, because nothing was picked.

---

## 307 — A Word document is repacked before it is read, in a thread with limits

**Context.** Sage's security review of 303 (COR-55) found two ways round the archive guard,
which 305 shares. The guard measured the `.xml` and `.rels` files and then handed mammoth
the upload. But the document itself names the files mammoth opens, so its text could be in
a file the guard had skipped. And the guard and JSZip could each find a different archive in
the same file. Either way a small upload could use up the server's memory, for every
organisation. The review also found that a document inside the limits needs many times its
size in memory. Neither import was in a release.

**Decision.**

- **The reader never opens the upload** (`zip-guard.ts`). The XML parts are unpacked once,
  against the cap, and mammoth is given a new uncompressed archive of those parts and
  nothing else. What was measured is what is read, so how two readers might disagree about
  the upload no longer matters. The review suggested unpacking every file, pictures too.
  Leaving out what no import uses is simpler, and does not refuse a document for the size
  of pictures it was going to drop. It also closes a third way in, found while fixing the
  two: mammoth unpacks its own `mammoth/style-map` even when told to ignore it.
- **Entries that overlap are refused.** Thousands of them could name the same bytes and
  have the guard itself unpack them once each.
- **8MB of XML, down from 25MB.** By the review's estimate a 200-page document has 2 to 5MB.
- **Reading, splitting and cleaning happen in a worker thread** (`read-word.ts`), with 768MB
  of heap and 20 seconds. A document that passes either is refused as too large, and only
  its thread ends. At 8MB, splitting and cleaning held the event loop for seconds, which is
  why they moved with the reading.
- **One document at a time for the whole API,** with six at most being read or waiting. The
  seventh is asked to try again in a minute. That makes one document's limit the limit for
  all of them. The review suggested one per organisation; one in all is a firmer bound on
  memory, at the cost of a wait.
- **The tests start the thread from the TypeScript source.** `src/test/typescript-threads.ts`
  tells Node that `x.js` is `x.ts` there. The application does not load it.

**Consequence.** A small document takes about a second longer, which is the thread starting.
A very large or densely formatted one that used to be read may now be refused, and its
author is told to split it. One organisation importing many heavy documents can make
another wait. An imported course is still cleaned again when it is saved, on the event
loop, as any saved lesson is. The 10 a minute throttle still counts by address.

---

## 308 — An organisation has one place in the Word import queue

**Context.** 307 reads one Word document at a time for the whole API, with six at most being
read or waiting. Sage's re-check (COR-62) measured what one author could do with that: six
small, heavy documents held every place for 80 seconds, and sending more kept it so. Every
other organisation's Word imports were refused for as long as that went on.

**Decision.** An organisation has one document being read or waiting at a time. A second is
refused with "Your organisation is already importing a document. Try again in a minute."
One document at a time and six places stay as they are, because they are what bounds memory.

**Consequence.** One organisation can hold another up by one document, 20 seconds at most,
and cannot shut it out. Two authors in one organisation importing at the same moment is
rare, and the second is told what to do. Six organisations importing at once still fill the
queue. The 10 a minute throttle still counts by address.

---

## 309 — An id that links two records is checked against the organisation first

**Context.** 121 keeps each organisation's rows apart with row-level security on `tenant_id`.
That stops anybody reading or changing another organisation's rows, but not linking to
them. Ids are global, so a foreign key accepts another organisation's group or course, and
the link row's own `tenant_id` is the caller's, so its policy passes. Tess's review (F-23,
COR-18) found two places that answered 200 and wrote such a row: inviting somebody into a
group, and a group's "Everyone in this group takes" list. Nothing leaked, because reads
stayed apart, but the link rows were wrong.

**Decision.** Every id a request sends that is written into a link row is counted first,
inside the caller's transaction, where row-level security hides every other organisation's
rows (`assertOwn` in `apps/api/src/tenancy/own-records.ts`). If any is missing, the request
is refused with a 422 on that field, saying "One of those groups no longer exists." (or
courses, paths, people), and nothing is written. That now covers an invitation's groups, a
group's courses and paths, a course's prerequisites, and the people named by id when
enrolling or when publishing and assigning. A path's courses, a course's instructors and a
group's members were already checked this way. Ids that are only read from, such as the
groups and paths chosen when enrolling, find nothing of another organisation's and add
nobody, so they are left as they are.

**Consequence.** The same answer for an id that belongs to another organisation and one that
was never real, so it confirms nothing. A screen that is out of date, such as a group
deleted in another tab, now gets that message instead of a save that half applies. Each
checked list costs one count. A second barrier in the database, keys on `(tenant_id, id)`
that each link row's foreign keys would use, is a follow-up to agree with Rowan.

---

## 310 — An office signs in from one address; wrong passwords are what is counted

**Context.** Signing in allowed five tries a minute per client address, at an
organisation's address and at the bare domain (COR-18 F-09). CoreLearn's customers are
contact centres, with a floor of people behind one internet connection. Forty of them
signing in at 8 AM got five sign-ins a minute between them, and the rest were told "Too
many attempts". Handing off from the bare domain (10), opening an invitation (10),
accepting one (5) and resetting a password (5) counted the same way.

**Decision.** The per-address limit on those steps is a bound on load, not on guessing.
Guessing is counted where it happens, in `SignInFailures`, before any password is
checked:

- **Per email (290, unchanged):** ten wrong passwords in fifteen minutes, then that
  email is refused until the oldest is fifteen minutes old. A right password or a
  completed reset clears it.
- **Per client address (new):** 75 wrong passwords in fifteen minutes, across every
  email, then the address is refused with "Too many wrong passwords from your network.
  Wait N minutes, then try again." 75 in fifteen minutes is the 300 an hour that the
  old five a minute let one connection try, so guessing a few passwords at each of many
  accounts is no easier than before. A right password takes only its own try off this
  count, never the earlier ones. Otherwise a guesser could sign in to an account of
  their own between guesses and keep the count at nothing.
- **Requests (`OFFICE_PER_MINUTE`):** 200 a minute per client address, per route, on
  sign-in at both addresses, the handoff, reset-password, and opening and accepting an
  invitation. Reset and invitation tokens are 256 random bits and are looked up before
  any password is hashed, so this limit has no guessing to stop there.

Both counts are kept for every email, registered or not, and are checked before the
password. A refusal reads the same whether or not the account exists.

**Checked against an office of 100.** A hundred people signing in within one minute, one
in five mistyping first, make 120 sign-in requests and 20 wrong passwords. That is inside
200 and inside 75. At the bare domain the same office makes 120 front-door sign-ins and
then 100 handoffs, each on its own route. The integration test
`office-sign-in.integration.test.ts` runs both, ten people at a time, and none is
refused. About 160 people with the same typing habits fit in one minute. A floor of 300
spread over five minutes fits, and its 60 typos stay under 75.

**Load.** argon2id at 19 MiB and t=2 (`password.ts`). One address can make at most 200
password checks a minute at an organisation's address. At the bare domain, which does at
least three checks a sign-in, it is 600. Before, the figures were 5 and 15.

**What stays.** Forgotten password stays at three a minute per address, at both
addresses. Every call may send an email. People who know their password never use it,
and somebody refused waits one minute. Signing up (`signup.controller.ts`) and the
staff console keep their limits: neither is a step a floor of agents takes together.

**Consequence.** One person or one machine inside an office can stop the whole office
signing in for up to fifteen minutes by getting 75 passwords wrong. That is the price of
counting guessing per connection; the alternative was a guesser getting the office's
allowance. A try counts against the address from the moment it is checked until its
password is found right. So 75 sign-ins arriving within one hash time (tens of
milliseconds) from one address would see the rest refused, which a floor of people does
not do. Both counts and the throttler are still in memory in one API process (290).
After signing in, every other route keeps the global 300 a minute per address per route
(`app.module.ts`). A large office's use of the app itself is not covered here and is
left to a follow-up.

---

## 311 — The bar of blocks has the bottom of a lesson to itself, and Save is above it

**Context.** The owner saw 304's bar in v1.10.0 and said the buttons were off (COR-65). They
were packed to the left of a half-empty row. On a short lesson the bar floated under it, in
the middle of the window. Save was 8px below the bar, so the two rows read as one, and a Save
that could not be pressed was a faded green nobody could read on a dark page. With a mouse at
768px the last blocks were cut off.

**Decision.**

- **The bar is docked on the window's bottom edge**, however short the lesson is, and nothing
  else is there. A page lesson's column now fills the window. Its icons are centred and
  evenly spaced, on soft circles rather than outlined ones.
- **A page lesson's Save is pinned to the top right**, under the app's header, beside Discard
  and one line that says where the draft stands or what is stopping it. Keeping both rows at the
  bottom, further apart, was turned down: it is two bars again, and takes the same height.
  Every other lesson and page of the builder has no bar of blocks, and keeps Save at the
  bottom.
- **Delete lesson is after the lesson's last part**, the other end of the page from Save. It is
  drawn above the bar and comes after it for a keyboard, so Tab from an empty lesson still
  goes to the blocks first (306).
- **The names are written wherever all fourteen fit**, which is a bar of 65rem or more, as
  well as on a touchscreen or a phone. Between, they are tooltips. The rule is the `named`
  variant in `globals.css`. A bar too narrow for one row of icons is two rows of seven for a
  mouse; a finger still scrolls it sideways, with the names.
- **Whatever is brought into view stops clear of both.** `scroll-padding` on the page while
  they are there, so Tab does not leave a field under either.
- **A lesson's Save that cannot be pressed is grey with readable text.** Only this one: the
  faded green is the design system's for every disabled main button, and changing it
  everywhere is a decision for the design system.

**Consequence.** Save moves for anyone used to it at the bottom of a page lesson. The outline's
scroller is now positioned, because its screen-reader text was making the page longer than
the window. Nothing changes in the API, the contracts or the database.

---

## 312 — A certificate that was revoked or has expired can be earned again

**Context.** Finishing a course looked for any certificate the learner had for it, and
issued nothing if there was one (232). A path did the same (245). One that had been revoked
or had expired counted too, so somebody who took the course again got no certificate and no
email, although the expiry reminder says "Taking the course again renews it" (F-08).

**Decision.** Only a certificate that still counts stops another: not revoked, and not
expired. `liveCertificate` is that rule, and it draws the line where the public check does.

- **The old one is kept as it was.** The new one is a new record with its own code. The old
  code still answers as it did: "expired", or not found for a revoked one.
- **A path has to be finished again.** Somebody who has had its certificate before is given
  another only when every course on it was finished after the last one was issued, or after
  it was revoked if it was. Without that, saving the path (245) would hand a withdrawn
  certificate straight back.
- **After an expiry the count starts at the issue date, not the expiry.** The reminder comes
  before the certificate lapses, so a course retaken because of it has to count.
- **Path certificates are decided one at a time per person and path,** behind an advisory
  lock. Two courses finished at once, or one finished while the path is saved, share no row
  to queue on. A course needs no lock: its finishes already queue on the enrolment.

**Consequence.** Retaking a course while its certificate still counts issues nothing, so
somebody who renews early has to finish again after it lapses. Taking a course again still
needs an administrator to reset it, because finished stays finished (233). Nobody is issued
anything by the release itself: a course finished again before it needs one more reset, but a
path whose courses were all finished again gives its certificate the next time it is saved.

---

## 313 — An administrator can change a person's role, and only the owner another administrator's

**Context.** Nobody's role could be changed after they were invited, though the app told
people to do it: handing over ownership answered "Make them an administrator first", and
deactivating the last administrator "Promote somebody else first" (F-02, COR-18). Inviting
them again did nothing, because they were already there. So ownership could not move, and
nobody could cover for an organisation's only administrator.

**Decision.** `PATCH /users/:id/role`, for whoever holds `user:edit`, makes somebody a
learner, an instructor or an administrator.

- **Who may change whose.** Never your own, and never the owner's: ownership moves only by
  being handed over (196). Another administrator's role is the owner's alone to change.
  That is already the rule for deactivating one, and without it here any administrator could
  make another a learner first and deactivate them second. Any administrator can make
  somebody an administrator, as any can already invite one.
- **The owner is always an active administrator**, so an organisation always has at least
  one. Everything that could break that waits its turn for one lock per organisation
  (`tenancy/administrators.ts`): changing a role, deactivating somebody, and handing over
  ownership, from the app or from the console. Before, ownership could be given to somebody
  at the moment they were being deactivated. Once it has the lock, a request also checks that
  whoever sent it is still an administrator.
- **It applies at once.** A session has never carried a role: it is read from the person's
  row on every request. So nobody is signed out, and somebody made a learner is refused on
  their next click. Their open tab may show the old menu until it next asks who they are, but
  nothing in it works.
- **An instructor's courses are left alone.** Made a learner, they stay named on the courses
  they taught, which gives a learner no rights. Nothing is lost, and they teach the same
  courses again if they are made an instructor again. "Who teaches it" shows them as a
  learner who cannot teach it, so an administrator can choose somebody else and take them
  off. Saving that list no longer refuses somebody who was already on it (217); a learner
  still cannot be added. Learning paths they made stay theirs in the same way.
- **It is recorded** in the dashboard's "Lately" feed, as invitations are (241): who, whom,
  from what and to what. Only administrators see it. This is a new value of
  `ActivityAction`, `ROLE_CHANGED`.

**Consequence.** Somebody invited or deactivated can be given a role too, which they have
when they accept or come back. The person is not emailed. An organisation with no owner can
promote people but not demote an administrator until the console gives it one. Going back
to a release from before this one breaks the dashboard of any organisation whose latest
twelve events include a change of role, because that release does not know the value, until
twelve newer ones have happened. The same was true of each lesson type and completion rule
added before (217, 302).

---

## 314 — The course editor has the whole window, and hiding the sidebar is not a choice anyone made

**Context.** The owner asked for the sidebar to get out of the way by itself whenever a course
is opened or created (COR-84). The sidebar already had a Collapse button, whose state is kept
in the browser (036), so the easy change was to set that. It would have collapsed the sidebar
on every other page too, and left it collapsed after the editor.

**Decision.**

- **At the address of a course's editor, in either working area, the sidebar is not shown at
  all**, rather than narrowed to its 64px of icons. The course outline is the editor's own list
  and stays. The rule is `editedCourseId` in `lib/navigation.ts`.
- **It is worked out from the address**, not set by an effect when the editor mounts. The server
  knows the address too, so a direct link or a refresh never paints the sidebar first, and
  there is nothing to put back on leaving.
- **Menu, in the top bar, brings it back**, and hides it again. It is one button that says
  whether it is expanded, so focus stays on it. The sidebar comes back at the width the person
  keeps it.
- **Having opened it is remembered for that course while its editor is open**, in memory only.
  Another course, or the same one opened again, starts with the whole window. The stored
  choice is written by the Collapse button and nothing else.
- **It appears and disappears without sliding.** The page is changing anyway, and there is no
  motion to reduce.
- **Below 768px nothing changes**: the sidebar was already a drawer there.
- **A link out of the editor asks about unsaved changes.** Only closing or refreshing the tab
  did, so with the menu a click away, opening it and picking a page would lose a half-written
  lesson. It is the dialog the outline already uses (211), and it covers every link on the
  page, the outline's All courses included.

**Consequence.** The bar of blocks (311) has more room, so its names show in a window from
about 1420px wide rather than 1660px, and it is one row at 768px. Two ways out still do not
ask: the browser's Back button, which the App Router cannot hold, and a page picked in the
command menu. The other screens with unsaved work are as they were; `useLeavingByLink` is
there for them.

---

## 315 — The course detail sends a learner only the lessons they may read

**Context.** 267 left a locked lesson's content in the course detail (`GET /courses/:slug`):
the player withheld it, but anybody reading the raw response could read ahead. The same
route also sent every lesson of a published assigned-only course to any learner in the
organisation, enrolled or not, although the player refuses them that course (COR-6). The
builder's copy by id was closed to learners in 282.

**Decision.** For somebody who does not build courses, or who is enrolled on this one, the
course detail withholds the content of:

- a lesson that has not opened for them yet (267), and
- every lesson of an assigned-only course they are not on.

A withheld lesson keeps its title, type, place and `isLocked`, and its content is
`withheldContent` from the contracts: the same shape, nothing of the lesson. A page is one
note saying it opens later. A survey keeps its setting and no questions. A quiz or an
assignment keeps only its id, because the routes behind it already check the lock and the
enrolment. `CourseDetail` keeps one contract, so the overview and the builder need no change.
The API and the mock use the same function.

A catalogue course is open to anybody in the organisation, so somebody who has not joined
yet still sees all of it, as before. An author previewing a course they are not on still sees
everything, open.

**Consequence.** This supersedes the Consequence paragraph of 267. Lesson files are still
served to anybody signed in to the organisation (M18). With the content withheld their ids
are no longer in the course detail, but an id learned elsewhere still downloads. Checking a
file against its lesson's enrolment and lock is left for a follow-up.

---

## 316 — The API makes a report's CSV, and refuses it without `report:export` or the feature

**Context.** 263 called reports export "the one switch the API cannot enforce". Reports built
the file in the browser from the rows on screen, and hid the button only when the
organisation's `reportsExport` feature was off. The server had no export route, and nothing
anywhere checked `report:export`. An instructor holds `report:view` and not `report:export`,
but still saw Export CSV on Teach > Progress (COR-6).

**Decision.**

- The API builds the file: `GET /reports/course-completion/export` and
  `GET /reports/learner-progress/export`, with the same `?range=` as the reports.
- Each needs `report:export`. The service then refuses with `403 FEATURE_OFF` when the
  organisation's plan has no export, before anything is read.
- The rows are the ones the report shows that person. An instructor's would still be their
  own courses, if the permission were ever granted to them.
- The columns and the CSV live in the contracts (`report-export.ts`). There is one definition
  for the API and the mock. Every cell goes through `csvCell`, so a formula someone typed
  stays text, and the file starts with a byte-order mark.
- The response is sent as an attachment with `Cache-Control: no-store`, as the
  organisation's data export is.
- Reports shows the button only when both rules allow it, and downloads from the API.
- A test checks that every permission in the contract is named somewhere in the API outside
  the file that grants them, so another permission nothing checks fails CI.

**Consequence.** This supersedes the first sentence of 263's Consequence. One limit is
accepted. The reports themselves must still return rows for the screen to work, so somebody
with `report:view` can copy the table by hand. "Export off" means no file and no bulk
download, not that the numbers are secret.

---

## 317 — The course home stops widening at 64rem

**Context.** With the sidebar out of the way (314), the course home's form took everything
beside the outline and the checklist: fields 1,174px wide in a 1920px window, and wider still
on a larger one. Lines that long are hard to read back (COR-86).

**Decision.** The form is at most 64rem wide. The limit is set on the whole course home, header
included, at 84.5rem: the form, the 1.5rem gap and the 19rem checklist. The checklist stays
beside the form and Preview stays above the checklist's edge; the spare room is on the right,
so the page does not shift sideways when another one is opened from the outline.

**Consequence.** It is reached in a window from 1728px wide, or 1968px with the menu open.
Anything narrower, a phone included, is as it was. The lesson editor, the outline planner and
Settings still use the full width: a lesson's bar of blocks is docked across it (311).

---

## 318 — Somebody not on a course gets one button that works, or a sentence saying who assigns it

**Context.** The course page offered Start to a learner who was not enrolled, and the player
then refused them the lesson (Tess L1, COR-5). Every lesson row was the same dead link, and the
card sent them back to the catalog to enrol. "How you finish" was three fixed lines that ignored
the course's completion rule, though 302 had already written the sentence.

**Decision.**

- **One button, from how they stand with the course** (`course-standing.ts`):
  - on the course: Start, Continue or Review, as before;
  - a learner who may join (the organisation's setting is on, and the course is published and
    in the catalog): **Add to my learning and start**. It enrols them, then opens the lesson the
    API says is next;
  - any other learner: no button, and "Your administrator assigns this course." An
    assigned-only course says this even with self-enrolment on, because the API would refuse;
  - somebody who builds courses: **Preview course**. Their lessons already open without an
    enrolment (200), and a preview must not put an author in their own reports. They can still
    add a course from the catalog.
- Until it is known which of these they are, the card shows a skeleton, not a guess. If that
  fails to load, it says so and offers Try again.
- Lesson rows are links only for somebody the lessons open for.
- **"How you finish" is `completionSentence`** for the learner, in the progress card under the
  button. On a phone the card stays on the page without the percentage and the button, which are
  in the bar at the bottom.
- **The breadcrumb goes back to where the link was.** Links say so in the address
  (`?from=catalog`, `home`, `notes` or `path:<slug>`, in `course-origin.ts`). Only those places
  are understood, so an address cannot name a destination of its own. With none, it is My
  learning, or the Catalog for a catalog course they are not on.
- **On a phone the PDF's zoom controls are a row above the page.** They floated over its first
  lines, because a phone's page fills the width.

**Consequence.** No API change. This replaces 286's last sentence: with self-enrolment off the
course page now says why it has no button. One gap is left in the API: the outline it sends
somebody who is not enrolled still lists lessons being written, which the course detail leaves
out (233), so the lesson count and "How you finish" can differ by those lessons until they join.

---

## 319 — A quiz's questions and an assignment's brief are for the people on the course

**Context.** 315 keeps the id of a quiz or an assignment in a lesson it withholds, "because the
routes behind it already check the lock and the enrolment". That was true of taking a quiz
(283) and not of reading one. `assertLessonOpen` says nothing about somebody who is not
enrolled, and it was the only check on three routes: the learner's copy of a quiz
(`GET /quizzes/:id/learner`, which has no answer key), an assignment's brief
(`GET /assignments/:id`) and handing work in (`POST /assignments/submit`). So a learner could
read the questions and the brief of an assigned-only course they were never given, and put work
in its marking queue, with ids the course detail had sent them.

**Decision.** Those three ask what starting a quiz already asked: an enrolment on the course, or
the right to edit it, and then whether the lesson has opened. It is one rule,
`assertMayOpenLesson`, which is `assertMayTakeQuiz` with a wider name, and the mock has the same
one. The refusal is the same too: 422, `NOT_ALLOWED`.

- **The right to edit covers everybody who is not on the course and needs the brief**: the
  builder, an author looking at their own course, and marking, since an instructor marks only
  the courses they teach (216) and an administrator edits any.
- **A catalogue course is no exception.** Its overview still shows its pages to somebody who has
  not joined (315), but quizzes and assignments are only ever opened in the player, which
  already answers that person 404. They join first.
- **An instructor of another course is refused.** They can still preview its lessons (200), and
  the preview shows a notice in place of a quiz or an assignment without asking for either.

**Consequence.** This corrects the reason given in 315. What 315 decided stands: the ids stay in
the course detail, and now say nothing on their own. Somebody who has left a course can no longer
open its quiz or its brief, and still has their own attempts and what they handed in. Uploading a
file for a hand-in still asks only what the assignment takes: a file that cannot be handed in is
swept after a day, as any other left behind is.

---

## 320 — The learner home sends one To do list, ordered by urgency in the contracts

**Context.** The home page leads with Continue: the started course with the least time left.
Something overdue sat further down, in a second list, and a certificate about to run out was
only in an email. The learner redesign the owner approved (COR-5) leads with one list instead
(COR-91). This is the API's half; the page still shows what it did.

**Decision.**

- **`GET /me/home` has `todo`**, in this order: overdue, due soonest, certificates to renew,
  started with no date, not started with no date. Within a group the earliest date is first,
  then the most recently opened, then the most recently assigned.
- **The order is `toDoList` in the contracts** (`todo.ts`). The API and the mock read their own
  rows and hand them to it, as they do for `rollUpEnrollment` (288).
- **Overdue is read from the due date**, not the stored status, which waits for the daily job.
- **Each row is an `EnrolledCourse`** with its `kind`, its `nextAction` and `renewBy`. It goes to
  `nextUnitId`, or to the course when there is no lesson left.
- **A started row always has a lesson to resume** (`nextUnitOf`, beside the rollup). That is the
  first one not done. When every lesson is done and the course still is not, a quiz is holding it
  at 99%, and it is that quiz; it used to be nothing. The course page and every other list of
  enrolments read the same rule, so they agree. A started course whose lessons have all been
  hidden or removed still has none.
- **`learnerKindOf` is the one place that says what a course is to a learner.** It answers
  `COURSE` for everything until there are lessons to sign or to attend. `SIGN`, `BOOK` and
  `JOIN` are in the contract and nothing sends them yet.
- **To renew means what the reminder email means**: a certificate that has not been revoked and
  runs out inside the organisation's reminder window. A finished course is listed only for
  that. One that was reset for it is listed as Start or Resume, and still says `renewBy`.
- **"Recently opened" is the last write to the course's lesson progress.** Opening any lesson
  makes one. There is no new column and no migration.
- **The list is not cut short**, so the page can say how many there are.

`continueLearning`, `dueSoon` and `inProgress` are as they were, apart from that quiz. They go
when the webapp has moved off them.

**Consequence.** A learner cannot renew alone yet. Finished stays finished until an
administrator resets the course (233), and finishing again while the certificate still counts
issues no new one (312). A row that says Renew opens a course with nothing left to do in it,
so the page needs that settled before it offers a Renew button. A row also goes when the
certificate runs out, as the reminder does. Any due date comes before any renewal, so a course
due in two months is above a certificate that runs out tomorrow. Marking a learner's work also
writes to their progress, so it can move a course up among those with no date.

---

## 321 — Whoever may edit a course reads its assignment briefs, even while a lesson is locked for them

**Context.** 319 lets somebody who may edit a course read its briefs, and 267 locks a lesson
for anybody enrolled until the ones before it are finished. Somebody who is both was treated as
a learner only. An author who joined their own course to try it, which the preview tells them to
do, was then refused its briefs with `LESSON_LOCKED` by `GET /assignments/:id`. That route also
serves two screens where they are not a learner. The builder showed "The brief could not load"
where the brief is written, so it could not be edited. The marking sheet left the brief out and
said nothing.

**Decision.** Reading a brief asks first whether the person may edit the course, and answers if
they may (`assertMayReadBrief`). Everybody else is asked what 319 asks. The mock has the same
rule.

- **Taking the quiz, uploading a file and handing work in still wait for the lesson**, for an
  editor who is on the course. Those are what they joined to do, and they are saved in their name.
- **So does the learner's copy of a quiz** (`GET /quizzes/:id/learner`). Only the player asks for
  it, to take the quiz. The builder reads the author's copy, which never asked about the lock.
- **It is the right to edit this course that counts**, not being an instructor. One who is taking
  a colleague's course waits like any other learner on it.

**Consequence.** The player is as it was: it is not sent a locked lesson's content, whoever asks,
so an author trying their course still meets its lessons in order.

---

## 322 — Resume opens the lesson; the course home is still first the first time

**Context.** DECISIONS 275 sent every Continue and Start to the course home, so the shape of
the course came before any lesson. For a course already started that is one press more on the
way back in, every time. The owner chose to skip it for resuming (COR-5 Q3, COR-92).

**Decision.**

- **Resume on a started course opens `/learn/<slug>/<nextUnitId>`** on the home's To do list,
  its other tabs and My learning. This changes 275 for resuming only.
- **Start still opens the course home**, so the first visit shows what is ahead. So do Review on
  a finished course, a started course with no lesson to resume, and a course to renew.
- **The rule is `nextHref` in `lib/learner-next.ts`.** The home, My learning and the finish
  dialog all ask it.
- **A row to renew says so, and its button promises no more than it does.** A learner cannot
  take a finished course again alone yet (320), so the button says "See course" and opens it.
  Under it: "Needs renewing · Certificate expires in 21 days" and "Ask your administrator to
  reopen the course." A course already reopened for it keeps Start or Resume, and says "Finish
  it again before then to renew." The Expired tab says the same about reopening. When learners
  can renew alone, the button becomes Renew.
- **The page heading is the tab's name**: To do, In progress, Completed or Expired.
- **Home leads with To do** (320), in four tabs: To do, In progress, Completed and Expired. To
  do's first row is the large card. This week and the streak sit beside it on a wide screen and
  below it on a phone. My learning gets an Expired tab too: a finished course whose newest
  certificate has run out, which is no longer under Completed.
- **Certificates are in the main navigation** beside Paths (COR-5 Q7), and no longer in the
  avatar menu. The phone tab bar keeps four tabs: Home, My learning, Catalog and More, which
  holds Paths and Certificates.
- **The finish dialog's second button is the next To do item**, not a recommended course. With
  nothing left to do there is no second button, and the third goes back to To do.

**Consequence.** Somebody resuming does not see the course home on the way in; Contents and the
✕ in the player still get there. Expired is worked out in the webapp from the learner's
certificates and their enrolments, so it is as complete as those two lists are.

---

## 323 — Next on a lesson's last screen is what finishes it

**Context.** A page lesson finished by itself once its last part was on screen and every
must-watch video had been watched (273). Opening a one-screen lesson finished it, so a learner
could see "Lesson complete" before reading a word. The owner chose to have Next finish it
(COR-5 Q2 = A, COR-92).

**Decision.**

- **A page lesson is finished by pressing Next on its last part.** The player calls the same
  completion endpoint as before, then goes on. Opening a lesson still records the opening
  (268), and must-watch videos still hold Next until watched; the API checks both, as before.
- **The footer says "Next finishes this lesson"** on the last part of an unfinished lesson, and
  "Lesson complete" once it is. On the last lesson of a course Next says "Finish lesson".
- **A locked next lesson does not hold Next back** while Next is what finishes this one, since
  finishing it is what opens the next.
- **If that finished the course, the finish dialog opens** and the learner stays on the lesson.
  If the server refuses, the footer says why and the learner stays.
- **The end of a module is a band**, on the first lesson of the next one (`ModuleBand`): "Module
  2, _Name_, done · 2 of 4 modules · 50% of the course". The full-page Module complete screen
  between lessons is gone. The band shows only when the outline agrees the module is done.
- **A running quiz owns the footer.** Its Back, Check and Next, its Submit and its results'
  buttons go in the player's footer bar, and the player's Previous and Next go away while it
  runs (`PlayerFooterBar`). On a failed quiz with a go left, Retry is the main button and moving
  on is the quiet one.
- Quizzes, assignments and surveys finish as they did: by passing, handing in or answering.
- **A quiz whose pass finishes the course says so twice, the same way**: "You have finished the
  course." above, and "Back to the course" on its button.

**Consequence.** Leaving a lesson by the ✕, Contents or the browser leaves it unfinished, even
on its last part. A learner who read to the end and closed the tab comes back to it in To do.

---

## 324 — Advice on renewing says to wait until the certificate expires

**Context.** Finishing a course again while its certificate still counts issues no new one
(312). The home page's To do row said "Finish it again before then to renew" (322), and the
expiry email "Taking the course again renews it". Somebody who did as they were told took the
whole course again, got nothing, and had to be reset and take it once more after the expiry.

**Decision.** The words follow the rule; the rule has not changed.

- **A finished course's row says** "Once it expires, ask your administrator to reopen the
  course." This changes the wording in 322. The button is still "See course".
- **One already reopened says** "To get a new one, finish the course after this one expires."
  It can be started before then; only the finish has to wait.
- **The email and its in-app notification say** to finish the training again after that date,
  and that an administrator can reopen it. "Training", because a path's certificate gets the
  same reminder.
- **`renewalAdvice` in `lib/learner-next.ts` holds the page's two sentences**, with a test, as
  the email's has.

**Consequence.** Nobody can renew without a gap: there is always a time between the old
certificate expiring and the new one being earned. Closing it means issuing a new certificate
to somebody who finishes again inside the reminder window, which is a change to 312.

---

## 325 — A certificate can be renewed in the days before it expires

**Context.** Finishing a course again while its certificate still counted issued no new one
(312), so nobody could renew without a gap: there was always a time between the old
certificate expiring and the new one being earned (324). Compliance courses are the ones
with an expiry, and a gap is what they are meant to prevent.

**Decision.** A certificate stops another only until the organisation's reminder window
opens: the days set at "Warn about expiring certificates", 30 unless changed. From then on,
finishing the course again issues the new one straight away. This changes the rule in 312.

- **The window is the reminder's own.** Whoever has been told that a certificate is running
  out can act on it, and nobody is told before they can. Before the window opens, finishing
  again still issues nothing.
- **The new one runs from the day the course is finished,** for as long as its template says,
  not from the day the old one would have expired. It says when somebody was last trained.
- **The old one is kept as it was,** and both codes answer "valid" until it expires.
- **A path is the same,** once every course on it has been finished again since its last
  certificate was issued (312). Saving a path in those days gives nobody another.
- **One already renewed is no longer "expiring".** Home, the reminder email, the dashboard's
  count and the administrator's list leave out a certificate that has a newer one, for the
  same person and the same course or path, that has not been revoked. A reminder queued
  before the renewal is not sent. In "My certificates" it says "Renewed" and goes last.
- **One finish is awarded once.** Two writes could both find a course newly finished, and
  only the certificate the first had issued stopped the second issuing another. That no
  longer holds for one that lasts less than the window, which is always inside it. So the
  rollup sets the finish date only where there is none, and awards only the write that set
  it. The course's points, which could be given twice, are now given once too. For a path,
  one issued since the last that was read stops another, however short it lasts.
- **The advice follows,** replacing the words in 324. A finished course says "Ask your
  administrator to reopen the course.", one already reopened "Finish it again before then to
  get a new one.", and the email to finish the training again before then.

**Consequence.** An administrator still has to reopen a finished course (233), so renewing in
time depends on them. Making the window shorter also makes the days for renewing fewer, for
people already reminded too. A certificate that lasts no longer than the window can be
renewed at any time. Nobody is issued anything by the release itself, but a path whose
courses were all finished again gives its certificate the next time it is saved, if the last
one is inside the window.

---

## 326 — Full screen shows the lesson, not only its video

**Context.** The owner found the video small, and in full screen Next was gone (COR-115). A
browser draws the full-screen element and nothing else, and ours was the video player. Iris's
design, with Remy's research, is on COR-117.

**Decision.**

- **What goes full screen is `LessonStage`**, an element round the whole lesson, in the layout
  of `/learn/[courseSlug]`. Each lesson is a route, and a full-screen element that leaves the
  page ends full screen; this one is still there after Next. The video is never moved in the
  page, or YouTube and Vimeo would load again.
- **Previous, the status line and Next in full screen are the lesson's footer**, drawn over the
  picture. There is one lock, one status line and one way on, so must-watch (269) and a quiz
  that owns the footer (323) hold as they do outside it.
- **Three bars, one rule** (`useStageBars`): they go together after three seconds with nobody
  there, and never while paused, ended, loading, or while the pointer or keyboard focus is in
  one, a drawer or dialog is open, or the skip-ahead notice shows.
- **Moving on to a video stays in full screen and plays it.** Moving on to anything else leaves
  full screen and opens at the title. Previous, J, K and Contents do the same. Which it is
  goes by the part the lesson opens on, not by the lesson's type: `stagedVideoIn` decides it on
  the way in, and for the end panel's "Opens outside full screen". The panel says nothing while
  the next lesson is locked, because what is in it has not been sent.
- **A video that ends stays in full screen**, with what is next and Watch again over its last
  frame. Nothing starts by itself. This replaces 281's rule that the end of a video leaves full
  screen, which stays in the builder: there it is still the player alone that enlarges.
- **Where a browser has no full screen for a page's own element**, as on an iPhone, the same
  button fills the window with the same stage. Apple's player is never used: it has no Next and
  no must-watch limit.
- **Dialogs are drawn inside the stage** through `PortalContainerContext`. Anything new that is
  added to the end of `<body>` in a lesson needs it too, or it opens unseen in full screen.
- **Outside full screen** a video part gives the picture all the height the header, one title
  row and the footer leave (`14rem`). The "Watched" line under it is gone, since the footer
  says the same; a video inside a reading keeps it.
- **Focus rings on the stage are the dark theme's, at full strength.** The base rule uses
  `--ring` and not `--color-ring`, which holds the page's colour even inside an element with a
  `data-theme` of its own. The ring round the picture has a dark line inside it, since green
  on a white picture is 2.2:1 however strong it is.
- **F** goes in and out. A video inside a reading can go full screen too.

**Consequence.** Leaving full screen for a reading or a quiz means pressing the button again on
the next video: a page cannot enter full screen without a press. In full screen YouTube's own
buttons inside its frame cannot be pressed, because the frame would keep the mouse to itself
and the bars could not come back.

---

## 328 — A lesson's way back to the course says where the course was opened from

**Context.** A course's breadcrumb goes back to where the link to it was, read from
`?from=` (318). The player's links back to the course had nothing in the address, so the
usual journey (a learning path, then the course, a lesson, then "Course home") ended on a
course whose breadcrumb said My learning (COR-112, F2).

**Decision.** The course page remembers the place in its own `?from=`, for each course, in
the tab's session storage. The player's links back to the course ("Course home", "See the
course", finishing the last lesson, the quiz's "Back to the course") put it back in the
address. The address still decides, as in 318. Storage only lets the player write it, and
only a place `course-origin.ts` understands is kept or read.

- **A course opened without `?from=` forgets** what it was opened from before, so a link
  in an email or a pasted address gets the fallback, not an older journey's place.
- **One tab, not the browser.** A course opened from Notes in one tab and from a path in
  another keeps each one's own place.

**Consequence.** Resume on Home and My learning still opens the lesson without going
through the course (322), so nothing is remembered and "Course home" falls back to My
learning, as before. With storage switched off the breadcrumb falls back too.
