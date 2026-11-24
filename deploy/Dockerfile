# syntax=docker/dockerfile:1

# CoreLearn's production images, from one Dockerfile and one build.
#
#   migrate  runs `prisma migrate deploy` as the owner role, then exits
#   api      the NestJS API
#   webapp   the app, as Next's standalone server
#   web      the marketing site, the same way
#
# All four come out of the `build` stage below, so BuildKit installs and builds
# the monorepo once however many targets compose asks for. migrate and api are
# that stage itself plus a command: they share every layer, which costs one
# copy of the dependencies on the server's disk rather than two. The Next apps
# copy out only their standalone output, which carries its own trimmed
# node_modules. See docs/DECISIONS.md 220.
#
# Built from the repo root: `docker compose -f deploy/compose.yaml build`.

# Keep in step with .nvmrc. Debian rather than Alpine, because argon2, sharp and
# Prisma's schema engine ship prebuilt binaries for glibc.
ARG NODE_VERSION=24.22.1

FROM node:${NODE_VERSION}-trixie-slim AS base
# The source label links each image to the repository on GitHub's registry, so
# it inherits the repository's access; deploy.sh prunes by the app label, which
# leaves other projects' images on a shared server alone.
LABEL org.opencontainers.image.source="https://github.com/Corepath-BPO/CoreLearn" \
      com.corepath.app="corelearn"
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    NEXT_TELEMETRY_DISABLED=1 \
    TURBO_TELEMETRY_DISABLED=1 \
    DO_NOT_TRACK=1
# openssl: Prisma's schema engine, which `migrate` runs, looks for libssl and
# refuses to start without it. ca-certificates: HTTPS to Microsoft Graph and R2.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /app

# ---------------------------------------------------------------------------
# Install and build everything once.
# ---------------------------------------------------------------------------
FROM base AS build

# The lockfile and the workspace settings first: `pnpm fetch` downloads every
# package the lockfile names, so this layer is reused until the lockfile
# changes rather than on every edit to the source. corepack installs the pnpm
# that package.json's packageManager names.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    corepack install \
 && pnpm fetch --store-dir /pnpm/store

COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prefer-offline --store-dir /pnpm/store

# Next's standalone output, for Docker only: everywhere else `next build` makes
# what `next start` and the e2e suite expect (DECISIONS 220).
ENV NEXT_OUTPUT=standalone

# NEXT_PUBLIC_* are written into the browser bundles at build time, so they are
# build arguments rather than settings the containers read when they start.
#
# NEXT_PUBLIC_API_URL is where the webapp's server hands /api/v1 on to: the
# corelearn-api service, on the compose network. The browser only ever uses its
# path, on the page's own origin, and Caddy sends that path straight to the API.
ARG NEXT_PUBLIC_API_URL=http://corelearn-api:4000/api/v1
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_APP_BASE_DOMAIN
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_APP_BASE_DOMAIN=$NEXT_PUBLIC_APP_BASE_DOMAIN

# pnpm rather than Turbo: Turbo hands a task only the environment variables it
# was told about, and NEXT_OUTPUT is not one of them. `name...` is the package
# and everything it depends on, built in dependency order.
#
# `prisma generate` loads prisma.config.ts, which will not resolve without a
# DATABASE_URL, although generating connects to nothing. A placeholder for this
# one command, so no image carries a connection string that looks real.
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" \
    pnpm --filter "@corelearn/api..." --filter "@corelearn/webapp..." --filter "@corelearn/web..." run build

# ---------------------------------------------------------------------------
# migrate: the owner role's job, run before the API starts.
# ---------------------------------------------------------------------------
FROM build AS migrate
WORKDIR /app/packages/database
# DATABASE_URL comes from compose. prisma.config.ts also tries ../../.env,
# which does not exist in the image, and carries on without it.
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

# ---------------------------------------------------------------------------
# api
# ---------------------------------------------------------------------------
FROM build AS api
ENV NODE_ENV=production
WORKDIR /app/apps/api
USER node
EXPOSE 4000
CMD ["node", "dist/main.js"]

# ---------------------------------------------------------------------------
# webapp and web: Next's standalone servers.
#
# The standalone folder mirrors the monorepo from outputFileTracingRoot down,
# so each server.js sits at apps/<name>/. It leaves out .next/static and
# public, which go beside it. Owned by node, because Next writes its cache
# under .next at runtime.
# ---------------------------------------------------------------------------
FROM node:${NODE_VERSION}-trixie-slim AS webapp
LABEL org.opencontainers.image.source="https://github.com/Corepath-BPO/CoreLearn" \
      com.corepath.app="corelearn"
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3001 \
    HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /app/apps/webapp/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/webapp/.next/static ./apps/webapp/.next/static
COPY --from=build --chown=node:node /app/apps/webapp/public ./apps/webapp/public
USER node
EXPOSE 3001
CMD ["node", "apps/webapp/server.js"]

FROM node:${NODE_VERSION}-trixie-slim AS web
LABEL org.opencontainers.image.source="https://github.com/Corepath-BPO/CoreLearn" \
      com.corepath.app="corelearn"
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
