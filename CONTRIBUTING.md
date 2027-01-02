# Contributing to sarpbc.org

Thanks for helping improve a clearer, healthier Rocket League esports community.

## Code of conduct

Participation is governed by [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## Review expectations

We aim to review pull requests within **7 days**. If yours is waiting longer, comment on the PR or open a gentle ping — we may have missed it.

## Prerequisites

- Node.js, as pinned in [`.nvmrc`](.nvmrc)
- **pnpm**, as pinned by `packageManager` in [`package.json`](package.json) (enforced via `only-allow`)
- Docker and Docker Compose for local Postgres + Redis

## Setup

```bash
pnpm install
cp apps/front/.env.example apps/front/.env
cp apps/admin/.env.example apps/admin/.env
cp apps/back/.env.example apps/back/.env
docker compose -f docker-compose.local.yml up -d
pnpm --filter back run mikro:migrate
pnpm dev
```

Local URLs: front `http://localhost:4000`, API `http://localhost:4001`, admin `http://localhost:4002`.

Bring your own third-party keys (PandaScore, Google and Twitch OAuth, Cloudflare Images). Respect each provider’s terms. See [NOTICE](NOTICE).

## Branch and commit names

Use one of these types: `feat`, `fix`, `perf`, `refactor`, `docs`, `style`, `test`, `build`, `ci`, `chore`, `revert`.

- Branches: `<type>/<kebab-case-description>`, for example `feat/player-search` or `fix/159-localized-seo`. The permanent `main` branch is exempt.
- Commit subjects and PR titles: `<type>(optional-scope): description`, for example `fix(back): repair player sync`. Use `!` before the colon for breaking changes, such as `feat(api)!: change player response`.
- Tool or agent name prefixes are rejected. The same naming rules apply to people and agents.
- Coding agents are neither mentioned nor credited. Commit messages, PR titles and PR descriptions that name Claude, Codex, Anthropic or OpenAI, such as a `Co-authored-by:` trailer or a "Generated with" footer, are rejected, as are Cursor co-author and session trailers. Turn off your tool's commit and pull request attribution settings.

`pnpm install` installs Lefthook. The hooks check the current branch before commits, commit messages before saving, and destination branches before pushes. Tags and branch deletions are exempt from the push check.

CI checks the source branch, PR title and description, and every commit introduced by the PR. Rebase onto `main` instead of creating commits with Git's default merge messages. Historical commits already on `main` are excluded. PR title edits rerun the checks, including for squash merges.

Keep both the `CI` and the `Branch and commit names` (workflow `Pull Request Names`) status checks required in GitHub's branch protection for `main`. Naming failures only block merges through the second one. Local hooks can be bypassed.

Run `pnpm test:git-names` to test the naming checks.

## CI and releases

The `CI` workflow runs on every pull request, whatever its base branch, and on every push to `main`. On `main`, every job must run and pass. Title and description edits do not rerun `CI`. A stacked pull request is checked against the branch below it. Retargeted to `main`, it keeps the checks of its last commit and only receives an `edited` event, so rebase it onto `main` and push to check it against `main`.

The backend job runs `pnpm --filter back test:migrations`. On pull requests it compares migrations with the base branch. On pushes to `main` it compares them with the previous `main` commit, so a migration merged out of timestamp order turns `main` red.

The `Boot production images` job of `CI` builds the back, front and admin images from their production Dockerfiles on an arm64 runner, the architecture of the production server, and starts them together against PostgreSQL and Redis, on `main` and on pull requests that touch one of the three apps or the packages they load. It fails when a container stops, `/health/ready` never answers, or the front home page or the admin login page does not render, which tests do not catch: a missing runtime dependency, a migration that cannot load or a server that crashes at start. The three images carry the same checks as their `HEALTHCHECK`, so a deployment that starts the new container before stopping the old one and rolls back on failure keeps the previous version when the new one never becomes healthy.

Run the same check before merging a risky change with `pnpm boot`, which needs Docker and ports 4000 to 4002 free. It serves the production builds on `http://localhost:4000` (front), `http://localhost:4002` (admin) and `http://localhost:4001` (API) with an empty database. Sign-in does not work there: the API runs in production mode and sets cookies for `sarpbc.org`. `pnpm boot:down` removes the stack and its data.

Rehearse a migration on real data with `BOOT_DUMP=/absolute/path/dump.sql pnpm boot`. PostgreSQL restores the dump, a plain SQL file from `pg_dump --no-owner --no-acl`, before the back image applies the pending migrations and the pages render from that data. Migrations run in one transaction, so a failure leaves the dump's schema untouched. A production dump holds personal data: keep it out of the repository and delete it afterwards.

On `main`, the `Boot production images` job pushes the images it started to `ghcr.io/sarpbc/back`, `front` and `admin` as `sha-<commit>`. `Create Release Tag` tags a `main` commit only after its `CI` push run succeeds, then points the release tag and `latest` of each image at that commit's `sha-<commit>` image without rebuilding it. Each application on the production server deploys `latest` from its registry webhook: GitHub reports every published image, and the server pulls the ones tagged `latest`, so production runs the images that booted in `CI`. The replay worker ships apart from releases: the `Docker` workflow pushes `ghcr.io/sarpbc/replay-worker` as `sha-<commit>` and `latest` when a change to `apps/replay-worker` reaches `main`. Running the `Create Release Tag` workflow manually is an escape hatch for a missed tag. It still requires a successful `CI` check on the dispatched commit and fails otherwise.

## Start here

| You want to…                      | Go to…                                                                                                                    |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Change public UI, pages, or copy  | `apps/front`                                                                                                              |
| Change API, data, or auth         | `apps/back`                                                                                                               |
| Add or change user-facing strings | every file in the locale folder (`en-US`, `fr-FR`, `pt-BR`, `es-ES`, `de-DE` on the front; `pnpm check:i18n` enforces it) |
| Staff admin console               | `apps/admin`                                                                                                              |
| Shared types or utilities         | `packages/types`, `packages/utils` (framework-independent — no Vue/Nuxt imports, `pnpm check:packages`)                   |
| Docs or OSS process               | Root `README.md`, this file                                                                                               |

## Project layout

| Path         | Stack                |
| ------------ | -------------------- |
| `apps/front` | Nuxt 4 public site   |
| `apps/admin` | Nuxt 4 staff console |
| `apps/back`  | NestJS API           |

## Pull requests

1. Open an issue first for larger changes when possible. [Good first issues](https://github.com/sarpbc/sarpbc/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) are a great entry point.
2. Keep diffs focused; match existing patterns.
3. Run before opening a PR:

```bash
pnpm lint
pnpm fmt:check
pnpm typecheck
pnpm check:i18n
pnpm check:packages
pnpm check:node
pnpm test:checks
pnpm --filter @sarpbc/utils test
pnpm --filter back typecheck:tests
pnpm --filter back test
pnpm --filter back test:architecture
pnpm --filter back test:contracts
pnpm --filter back test:migrations
pnpm --filter front build
pnpm --filter admin build
```

This is the list CI runs, minus the Docker-based `pnpm --filter back test:cov`. Run the back commands when you touch the API or shared packages, and the front or admin build for the app you changed.

4. User-facing strings in Nuxt apps must use i18n (every locale the app supports). No hardcoded copy in templates.
5. Backend validation / HTTP errors should be actionable for the UI (what failed + what to do next).
6. Do not commit `.env`, secrets, or production credentials.

## Recognition

Legal attribution for the project as a whole is in [NOTICE](NOTICE).

## Security

Report vulnerabilities privately via [SECURITY.md](SECURITY.md). Do not open public issues for exploitable bugs.

## License and trademarks

Contributions are accepted under the [Apache License 2.0](LICENSE). Branding rules: [docs/TRADEMARK.md](docs/TRADEMARK.md).
