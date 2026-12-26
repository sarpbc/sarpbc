# apps/back — NestJS API

NestJS API for sarpbc.org: competitive data, news, forums, auth, admin operations, and the [MCP server](../../docs/MCP.md).

|          |                                        |
| -------- | -------------------------------------- |
| **Port** | `4001`                                 |
| **Env**  | `apps/back/.env` (from `.env.example`) |
| **Dev**  | `pnpm dev:back` from repo root         |

## Setup

From the repository root:

```bash
pnpm install
cp apps/back/.env.example apps/back/.env
docker compose -f docker-compose.local.yml up -d
pnpm --filter back run mikro:migrate
pnpm dev:back
```

API base: http://localhost:4001

The HTTP server trusts loopback and private-network proxies, then keys the default limit (100 requests per minute) on the visitor address. When that hop is a Cloudflare edge, the visitor address is `CF-Connecting-IP`. A direct client cannot choose their bucket by sending that header. Requests that present `INTERNAL_API_TOKEN` in `x-sarpbc-internal` are limited separately at 400 requests per minute, keyed by the public address in `x-sarpbc-client` when that header is present. Without the token the client header is ignored. Leave the token unset in local development; loopback calls are already skipped.

Bring your own third-party keys (PandaScore, Google and Twitch OAuth, Cloudflare Images). See root [README.md](../../README.md).

## Build

`pnpm --filter back build` type-checks the sources, then bundles them with Vite. `dist/` holds ES modules: `main.js`, `migrate.js`, one file per migration and the chunks they share. The `@sarpbc/*` sources are part of the bundle. Packages listed in `dependencies` are loaded from `node_modules` at runtime; every other import is bundled. Production runs with `--enable-source-maps`, so stack traces point to the TypeScript sources. `pnpm dev:back` rebuilds on every change and restarts the API.

## Database migrations

MikroORM TypeScript migrations live in `src/infrastructure/database/migrations/`. The CLI and Docker entrypoint use the same migrations. Docker applies their compiled JavaScript files before starting the API.

From the repository root, generate and apply a migration with:

```bash
pnpm --filter back exec mikro-orm migration:create
pnpm --filter back run mikro:migrate
```

Integration tests rebuild a fresh PostgreSQL database through these migrations and verify that the resulting schema matches the ORM entities.

## Game stats from Ballchasing

Admins set an event's Ballchasing group on its admin page; the API then imports per-game player stats after each match. The flow, the matching rules and the rate limits are in [docs/GAME_STATS.md](../../docs/GAME_STATS.md).

Local setup only needs `BALLCHASING_API_KEY` in `apps/back/.env`, with your key from https://ballchasing.com/upload. Without it, setting a group or importing returns an error explaining what to set, and the automatic import does nothing.

## Live Twitch streamers

The footer strip lists tracked Twitch channels that are live in Rocket League. Set `TWITCH_CLIENT_ID` and `TWITCH_CLIENT_SECRET` to enable it; without them `GET /streamers/live` returns an empty list and never calls Twitch. Staff with `streamers.manage` edit the channel list in the admin app.

The result is cached in Redis for 90 seconds, so Twitch receives at most one request per window, and `GET /streamers/live` sends `Cache-Control: public, max-age=60`. One instance refreshes at a time; the others serve the previous result. On a Twitch failure the endpoint returns the previous result for up to 10 minutes, then an empty list. Adding or removing a channel clears the cache and discards any refresh already in flight.

To load development channels into a local database after migrating:

```bash
docker compose -f docker-compose.local.yml exec -T postgresdb psql -U sarpbc -d sarpbc < apps/back/scripts/dev-seed/twitch-streamers.sql
```

## Tests

Vitest runs unit, HTTP smoke, and PostgreSQL/Redis integration tests as separate projects. Vitest reads the decorator options of `tsconfig.json`, so the HTTP tests run with the NestJS decorator metadata.

```bash
pnpm --filter back test
pnpm --filter back test:watch
pnpm --filter back test:cov
pnpm --filter back test:e2e
pnpm --filter back test:integration
pnpm --filter back typecheck:tests
```

`test:integration` builds the migrations and verifies the backend against disposable PostgreSQL and Redis containers. `test:cov` runs all projects and combines their coverage of the TypeScript sources. Both commands require Docker.

Coverage includes business rules, use cases, HTTP controllers, guards, repositories, transactions, cache adapters, and integrations. It excludes tests, type declarations, DTOs, Nest modules, ORM schema declarations, migrations, the entrypoint, and the ORM configuration and entity registry. Migrations still run in the integration tests.

The HTML report is written to `coverage/index.html`, with totals in `coverage/coverage-summary.json`.
CI requires at least 70% line and statement coverage across the combined projects.

## Contributing

- Feature modules use `domain`, `application`, and `infrastructure` layers. See [Backend architecture](ARCHITECTURE.md).
- HTTP errors should be actionable for the Nuxt apps.
- Run the checks listed in [CONTRIBUTING.md](../../CONTRIBUTING.md#pull-requests) before opening a PR.

See [CONTRIBUTING.md](../../CONTRIBUTING.md) at the repo root.
