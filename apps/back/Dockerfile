# syntax=docker/dockerfile:1.7

# Monorepo context: always build from repository root (--file apps/back/Dockerfile).
ARG NODE_VERSION=26.15.1

FROM node:${NODE_VERSION}-bookworm-slim AS base

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json ./
RUN npm install -g "pnpm@$(node -p "require('./package.json').packageManager.replace(/^pnpm@|\+.*$/g, '')")"

FROM base AS build

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc* ./
COPY packages ./packages
COPY apps/back ./apps/back

# Install after package sources are present so workspace package
# node_modules (e.g. packages/utils → @sarpbc/types) are linked for the bundler.
# `--filter ./apps/back...` alone links packages into apps/back/node_modules only;
# the bundler then fails resolving imports from the utils sources.
# Without packages/types, `pnpm run` finds it has no modules directory and reinstalls
# with a narrower scope, which removes slugify (a utils-only dependency) from the virtual store.
RUN --mount=type=cache,target=/pnpm/store,id=pnpm-store-back \
    pnpm install --frozen-lockfile --store-dir=/pnpm/store \
      --filter ./apps/back... \
      --filter ./packages/utils... \
      --filter ./packages/types...

RUN pnpm --filter ./apps/back run build \
  && test -f /app/apps/back/dist/migrate.js \
  && test -f /app/apps/back/dist/main.js \
  && test -d /app/apps/back/dist/infrastructure/database/migrations \
  && chmod +x /app/apps/back/entrypoint.sh

RUN --mount=type=cache,target=/pnpm/store,id=pnpm-store-back \
    rm -rf /app/node_modules /app/apps/back/node_modules /app/packages/utils/node_modules /app/packages/types/node_modules \
    && pnpm install --frozen-lockfile --prod --store-dir=/pnpm/store \
      --filter ./apps/back

FROM base AS runtime

ENV NODE_ENV=production
# Dependencies are installed at build time; otherwise pnpm run tries to reinstall them at every start.
ENV pnpm_config_verify_deps_before_run=false

ARG APP_RELEASE=unknown

RUN addgroup --system --gid 1001 app \
  && adduser --system --uid 1001 --ingroup app --home /nonexistent --shell /usr/sbin/nologin app

COPY --from=build --chown=app:app /app/pnpm-lock.yaml /app/pnpm-workspace.yaml ./
COPY --from=build --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/apps/back ./apps/back

LABEL org.opencontainers.image.revision="${APP_RELEASE}"
LABEL org.opencontainers.image.source="https://github.com/sarpbc/sarpbc"

USER app

WORKDIR /app/apps/back

ENTRYPOINT ["/app/apps/back/entrypoint.sh"]
EXPOSE 4001

HEALTHCHECK --interval=30s --timeout=10s --start-period=300s --start-interval=2s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT ?? 4001) + '/health/ready').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

CMD ["pnpm", "run", "start:prod"]
