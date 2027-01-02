# sarpbc.org

Open-source Rocket League esports platform: news, competitive data, forums and community games. Live at [sarpbc.org](https://sarpbc.org).

The project is independent and free for fans. It is not affiliated with Psyonix LLC or Epic Games, Inc., and it promotes no betting.

## Layout

| Path                     | Purpose                                                    |
| ------------------------ | ---------------------------------------------------------- |
| `apps/front`             | Public Nuxt 4 website (port 4000)                          |
| `apps/back`              | NestJS API with MikroORM, PostgreSQL and Redis (port 4001) |
| `apps/admin`             | Nuxt 4 staff application (port 4002)                       |
| `apps/catalog`           | Component catalog for `@sarpbc/design` (port 4100)         |
| `apps/clipper`           | Windows desktop app that clips plays (Tauri)               |
| `apps/replay-worker`     | Rust worker that analyses replay files for the API         |
| `packages/*`             | Shared types, utilities, composables and components        |
| `tools/stream-score-ocr` | Reads series scores from a stream for staff to confirm     |

## Run locally

Requires the Node.js version in `.nvmrc`, pnpm and Docker.

```bash
pnpm install
cp apps/front/.env.example apps/front/.env
cp apps/admin/.env.example apps/admin/.env
cp apps/back/.env.example apps/back/.env
docker compose -f docker-compose.local.yml up -d
pnpm --filter back run mikro:migrate
pnpm dev
```

## Checks

```bash
pnpm lint
pnpm fmt:check
pnpm typecheck
pnpm --filter back test
```

## Contributing

Pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md) first. Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## License

[Apache-2.0](LICENSE). See [NOTICE](NOTICE) for third-party services. The sarpbc.org name and logos are covered by [docs/TRADEMARK.md](docs/TRADEMARK.md).
