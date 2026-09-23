# CoreLearn

A learning management system for workplace training: build a course, enrol your team,
track progress, issue certificates.

Phase 1 builds every screen against a typed mock data layer, so the product can be
reviewed before the API exists. See [`docs/PROGRESS.md`](docs/PROGRESS.md) for where
things stand and [`docs/DECISIONS.md`](docs/DECISIONS.md) for why they are the way they
are.

## Requirements

- Node 24.18.0 (`.nvmrc`)
- pnpm 11 (`corepack enable`)

## Getting started

```bash
pnpm install
pnpm dev
```

| App           | URL                   | What it is     |
| ------------- | --------------------- | -------------- |
| `apps/web`    | http://localhost:3000 | Marketing site |
| `apps/webapp` | http://localhost:3001 | The LMS        |

Design system reference pages, development builds only:

- http://localhost:3001/dev/kitchen-sink — every design token and primitive
- http://localhost:3001/dev/type — type specimen

## Commands

```bash
pnpm lint        # ESLint across every package
pnpm typecheck   # tsc --noEmit across every package
pnpm test        # Vitest — packages, plus the app's pure modules
pnpm e2e         # Playwright, against a running dev server
pnpm build       # production build of both apps
pnpm format      # Prettier write
```

The end-to-end tests drive both apps, and include an axe pass over a screen of each
shape. They reuse whatever `pnpm dev` already has running, and start their own servers
in CI. Once per machine, fetch the browser:

```bash
pnpm --filter @corelearn/e2e e2e:install
```

If something else on your machine holds 3000 or 3001, move them:

```bash
WEB_PORT=3100 WEBAPP_PORT=3101 pnpm e2e
```

Add a shadcn component to the shared UI package:

```bash
pnpm ui:add dialog
```

This runs the shadcn CLI and then rewrites its `lucide-react` imports to Phosphor, so
the repo keeps one icon family. An unmapped icon fails loudly — add it to `ICON_MAP` in
`scripts/ui-add.mjs`.

## Layout

```
apps/
  web/            Next.js — marketing site
  webapp/         Next.js — the LMS
packages/
  ui/             Design tokens, shadcn components, custom primitives
  contracts/      zod schemas — the single source of truth for every shape
  api-client/     ApiClient interface, query keys, TanStack Query hooks
  config/         Shared eslint / tsconfig / prettier presets
e2e/              Playwright specs for both apps, plus the axe sweep
docs/
  PROGRESS.md     Milestone checklist
  DECISIONS.md    Decision log
```

## Conventions

- Types come from `z.infer`. Never hand-write a duplicate of a schema.
- Screens talk to hooks, never to an API client directly.
- Styling uses design tokens. Hex literals in `.tsx` files are a lint error.
- Icons come from `@phosphor-icons/react/dist/ssr`. Importing `lucide-react` is a lint
  error.
- Server components by default; `"use client"` only at the leaves that need it.
