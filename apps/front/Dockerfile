# syntax=docker/dockerfile:1.7

# Monorepo context: always build from repository root (--file apps/front/Dockerfile).
ARG NODE_VERSION=26.15.1

FROM node:${NODE_VERSION}-alpine AS base

WORKDIR /app
COPY package.json ./
RUN apk add --no-cache libc6-compat \
  && npm install -g "pnpm@$(node -p "require('./package.json').packageManager.replace(/^pnpm@|\+.*$/g, '')")"

FROM base AS build

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc* ./
COPY packages ./packages
COPY apps/front ./apps/front

RUN --mount=type=cache,target=/pnpm/store,id=pnpm-store-front \
    pnpm install --frozen-lockfile --store-dir=/pnpm/store --filter ./apps/front...

WORKDIR /app/apps/front

ENV NODE_OPTIONS=--max-old-space-size=8192

RUN pnpm run build

FROM node:${NODE_VERSION}-alpine AS runtime

ENV NODE_ENV=production
ENV NITRO_HOST=0.0.0.0
ENV NITRO_PORT=4000

ARG APP_RELEASE=unknown
LABEL org.opencontainers.image.revision="${APP_RELEASE}"
LABEL org.opencontainers.image.source="https://github.com/sarpbc/sarpbc"

RUN addgroup -g 1001 -S app && adduser -S -u 1001 -G app app

WORKDIR /app

COPY --from=build --chown=app:app /app/apps/front/.output/ ./

USER app
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --start-interval=2s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.NITRO_PORT + '/').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

CMD ["node", "/app/server/index.mjs"]
