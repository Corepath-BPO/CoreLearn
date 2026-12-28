# CoreLearn

A learning management system for workplace training: build a course, enrol your team,
track progress, issue certificates.

Every screen was built against a typed mock data layer first, so the product could be
reviewed before the API existed. The API exists now, and the app runs against either —
the mock by default, Postgres when you point it at one. See
[`docs/PROGRESS.md`](docs/PROGRESS.md) for where things stand and
[`docs/DECISIONS.md`](docs/DECISIONS.md) for why they are the way they are.

## Requirements

- Node 24.22.1 (`.nvmrc`)
- pnpm 11 (`corepack enable`)
- Docker, for the API only — the apps run without it

## Getting started

```bash
cp .env.example .env
pnpm install
pnpm dev
```

The `.env` is not optional even without a database: `prisma generate` reads
`prisma.config.ts`, which needs `DATABASE_URL` to resolve, so the database package will
not generate its client without one — and everything builds through it. Nothing in
`.env.example` is a secret.

| App           | URL                   | What it is     |
| ------------- | --------------------- | -------------- |
| `apps/web`    | http://localhost:3000 | Marketing site |
| `apps/webapp` | http://localhost:3001 | The LMS        |

That runs on mock data: no database, no Docker, every screen populated, and a toolbar in
the corner for switching persona, forcing an empty or failed state, and slowing the
network down. Any password signs you in.

Design system reference pages, development builds only:

- http://localhost:3001/dev/kitchen-sink — every design token and primitive
- http://localhost:3001/dev/type — type specimen

### Against the real API

```bash
pnpm db:up         # Postgres 18 in Docker
pnpm db:setup      # migrate, then seed
pnpm dev           # apps/api comes up on :4000 with the rest
```

Then tell the webapp where to find it:

```bash
NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1 pnpm --filter @corelearn/webapp dev
```

The seed builds one tenant, Northwind Group, with the same data the mock serves. Sign in
with any seeded address and `CoreLearn!Demo2026` — the seeder prints one address of each
role when it finishes. (The second tenant that proves isolation works is created by the
API's integration tests, not by the seed.)

The variable is the whole switch: set, the app builds an `HttpApiClient`; unset, it falls
back to the mock. Nothing else in the app knows which it got.

### Organisations and addresses

Every organisation is a subdomain: `corepath.corelearn.app` in production, and
`corepath.localhost:3001` locally — browsers send every `*.localhost` name to this
machine, so there is nothing to configure. Plain `localhost:3001` is the front door, as
the bare domain is in production: sign in there and you are handed on to your own
organisation's address, or choose one if you are at several. The browser reaches the API
through the app's own origin (`/api/v1`), which the webapp forwards to
`NEXT_PUBLIC_API_URL`.

`DEFAULT_TENANT_SLUG` is for a single-tenant installation only: set, the bare domain _is_
that organisation and there is no front door. Leave it empty locally.

### A new organisation

An owner signs up at `/signup` (the marketing site's "Start free"): the form emails a link
— to Mailpit locally — and following it confirms their address. The request then waits in
the console, below, and approving it there creates the organisation on its own subdomain
with them as its administrator. Everybody after them is invited.

An organisation can also be made by a command, which invites its first administrator by
email through `MAIL_TRANSPORT` (Mailpit unless you say `graph`):

```bash
pnpm --filter @corelearn/api build
pnpm --filter @corelearn/api org:create -- --slug corepath --name "Corepath BPO" --admin you@example.com
```

The link in the email lets them choose their own name and password, at
`corepath.localhost:3001`. Re-seeding (`pnpm db:setup`, and every API end-to-end test) resets only the seed's Northwind
organisation and leaves any other alone.

### The console

CoreLearn's own staff work at <http://console.localhost:3001>: sign-up requests,
organisations, and who is on the staff. The first member of staff is made by a command,
which emails them a link to choose a password:

```bash
pnpm --filter @corelearn/api build
pnpm --filter @corelearn/api staff:create -- --email you@example.com --first Ada --last Lovelace
```

### Email

Against the real API, everything that sends email — invitations, password resets, "you've
been enrolled", marked work, certificates, and the daily and weekly reminders — sends it
to **Mailpit**, which `pnpm db:up` starts beside Postgres. Every message lands at
http://localhost:8025, whoever it is addressed to. Nothing reaches a real inbox.

Real email goes through Microsoft 365, via Microsoft Graph, as one mailbox. Fill in the
four `MICROSOFT_*` variables in `.env` (see `.env.example`) and set `MAIL_TRANSPORT=graph`.
The seed's people are all `@northwind.example`, which does not exist, so invite yourself
before expecting anything to arrive.

Sending happens in a job queue (pg-boss, in the same Postgres), so a request never waits
on Microsoft. The reminders run on a schedule — 08:00 daily and Mondays by default, set
by `REMINDERS_CRON`, `WEEKLY_SUMMARY_CRON` and `JOBS_TIMEZONE`. Every email the API sends
is a row in `email_deliveries`, with its status and, if it failed, why.

### Files

Uploads — assignment files, the organisation's logo and mark, course covers, and lessons'
PDFs and audio — go to an S3-compatible bucket. Locally that is **S3Mock**, which
`pnpm db:up` starts on port 9090; nothing leaves the machine. Production uses Cloudflare R2
(or S3): fill in the `STORAGE_*` variables in `.env` (see `.env.example`) and set
`STORAGE_DRIVER=s3`.

The browser reads every uploaded file from `/api/v1/files/<id>` on the app's own origin.
The webapp forwards that path to the API; in production, route it to the API in front of
both. The API decides who may read each file — a logo is public, a lesson needs a session,
a submission is for its author and the people who mark — and a daily job deletes uploads
nothing refers to.

On the mock there is no bucket: a logo is kept as the picture itself, and anything else
stands in as a bundled sample of the same kind.

## Commands

```bash
pnpm lint          # ESLint across every package
pnpm typecheck     # tsc --noEmit across every package
pnpm test          # Vitest — packages, the API, and the app's pure modules
pnpm e2e           # Playwright against the mock
pnpm build         # production build
pnpm format        # Prettier write
pnpm format:check  # Prettier check, which is what CI runs
```

`pnpm lint` and `pnpm build` want about 6 GB of free memory: the webapp's ESLint and Next
build each take 2–3 GB, and Turbo runs packages side by side. On a smaller machine the
webapp's step is killed (exit 137). Run one package at a time instead:
`pnpm lint --concurrency=1`, or `pnpm --filter @corelearn/webapp lint` on its own.

`pnpm test` includes the API's integration tests, and those need the database up and
seeded — they fail rather than skip without it, because a security test that passes
because it did not run is worse than no test.

Database, all of them against the Docker Postgres:

```bash
pnpm db:up       # start it
pnpm db:setup    # migrate + seed
pnpm db:reset    # drop, migrate, seed — everything you had goes
pnpm db:studio   # Prisma Studio
pnpm db:down     # stop it
```

The end-to-end tests drive both apps, and include an axe pass over a screen of each
shape. They reuse whatever `pnpm dev` already has running, and start their own servers in
CI. Once per machine, fetch the browser:

```bash
pnpm --filter @corelearn/e2e e2e:install
```

The same specs run against the real API, which is what proves the two implementations of
`ApiClient` behave alike. It needs the database up and seeded, and it re-seeds between
tests, so it runs serially and takes a few minutes:

```bash
pnpm --filter @corelearn/e2e e2e:api
```

If something else on your machine holds 3000 or 3001, move them:

```bash
WEB_PORT=3100 WEBAPP_PORT=3101 pnpm e2e
```

## Deploying

Production runs with Docker Compose at corelearn.academy, on a server it shares with
other sites, behind the edge proxy they all share: the marketing site on the domain itself, the
front door at `app.`, each organisation at its own subdomain. Everything it runs is in
`deploy/`, and [docs/DEPLOY.md](docs/DEPLOY.md) goes from nothing to a running
installation, then covers updates, backups and restores.

## CI

`.github/workflows/ci.yml` runs on every pull request and on pushes to `main`, as three
jobs: formatting / lint / types / tests / build, the mock end-to-end suite, and the same
end-to-end suite against a real API and Postgres.

`.github/workflows/images.yml` builds the production images, creates a database from
nothing, runs every migration, checks each service answers and validates the Caddy
routes. On every commit to `main` it then publishes the images to GitHub's registry,
tagged with the commit; for a published `vX.Y.Z` release, tagged with its version as
well, which the server deploys by itself (docs/DEPLOY.md, Releasing). On a pull request it
runs only when something the images are built from changes.

The database comes from this repo's own `docker-compose.yml` rather than a GitHub
`services:` block, because the two roles that make row-level security mean anything are
created by an init script mounted from the repo — and a second definition of them in
workflow YAML would be the one nobody tests.

Everything CI runs, you can run: `pnpm format:check && pnpm lint && pnpm typecheck &&
pnpm test && pnpm build`, then the two e2e commands above.

Add a shadcn component to the shared UI package:

```bash
pnpm ui:add dialog
```

This runs the shadcn CLI and then rewrites its `lucide-react` imports to Phosphor, so the
repo keeps one icon family. An unmapped icon fails loudly — add it to `ICON_MAP` in
`scripts/ui-add.mjs`.

## Layout

```
apps/
  web/            Next.js — marketing site
  webapp/         Next.js — the LMS
  api/            NestJS — the API
packages/
  ui/             Design tokens, shadcn components, custom primitives
  contracts/      zod schemas — the single source of truth for every shape
  api-client/     ApiClient interface, the mock and HTTP implementations, query hooks
  database/       Prisma schema, migrations, RLS policies, seed
  config/         Shared eslint / tsconfig / prettier presets
e2e/              Playwright specs for both apps, plus the axe sweep
docs/
  PROGRESS.md     Milestone checklist
  DECISIONS.md    Decision log
```

## Conventions

- Types come from `z.infer`. Never hand-write a duplicate of a schema.
- Screens talk to hooks, never to an API client directly.
- The API validates every request and every response against the same contracts, and so
  does the HTTP client. Drift surfaces at the boundary, not three components later.
- Styling uses design tokens. Hex literals in `.tsx` files are a lint error.
- Icons come from `@phosphor-icons/react/dist/ssr`. Importing `lucide-react` is a lint
  error.
- Server components by default; `"use client"` only at the leaves that need it.
- Tenant isolation is enforced by Postgres row-level security, not by remembering to add
  a `where` clause.
- Author-written HTML is cleaned by the API before it is stored
  (`apps/api/src/common/rich-text.ts`). Anything rendered with
  `dangerouslySetInnerHTML` must have come through it.
- Every webapp page is served with a nonce-based Content-Security-Policy from
  `apps/webapp/src/proxy.ts`, so every page renders per request. The e2e suite fails on
  any CSP violation; a new third-party origin belongs in
  `apps/webapp/src/lib/content-security-policy.ts`, with a reason.
