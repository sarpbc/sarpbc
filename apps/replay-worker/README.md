# replay-worker

The sarpbc.org replay analysis worker. It runs outside the API, pulls analysis jobs from it,
keeps every `.replay` file in R2 and sends back per-player statistics that Ballchasing does
not provide. The API never waits for it: it stores jobs in PostgreSQL and hands one out per
claim.

## How a job runs

1. `POST /replay-analysis/claim` with `Authorization: Bearer $REPLAY_WORKER_TOKEN`. `204` means
   no job: the worker sleeps `POLL_INTERVAL_SECONDS` and claims again. `200` returns
   `{ jobId, leaseId, ballchasingId, leaseExpiresAt, file }`.
2. When `file.kind` is `stored`, the worker reads the replay from the presigned R2 URL.
   When it is `upload`, it downloads `GET https://ballchasing.com/api/replays/{id}/file`, then
   stores it with a `PUT` to the presigned URL (`Content-Type: application/octet-stream`).
   Downloads start at least 2 seconds apart. A `429` waits `Retry-After` when it is positive,
   or else 15 s, doubling up to 10 minutes, for up to 8 retries. A `404` fails the job for good.
3. The worker parses the file with [boxcars](https://github.com/nickbabcock/boxcars) and posts
   `POST /replay-analysis/jobs/{jobId}/result` with
   `{ leaseId, parserVersion, fileSize, replay }`. On any error, it posts
   `POST /replay-analysis/jobs/{jobId}/failure` with `{ leaseId, error, retryable }` instead.
   Transfer errors are retryable; a file that cannot be parsed or a replay Ballchasing no
   longer has is not. A `409` means the lease was lost, and the worker moves on. Other report
   errors are retried after 2, 10 and 30 seconds. After that, the lease expires and the API
   hands the job out again.
4. The worker claims the next job right away.

It logs one line per job, for example
`job=… replay=… outcome=done fetch_ms=5 analysis_ms=32 total_ms=40`. `outcome` is `done`,
`failed`, `lease_lost` or `report_failed`. `SIGTERM` or Ctrl-C stops it at once. The lease of
an interrupted job expires, and the API hands that job out again.

## Configuration

| Variable                | Required | Purpose                                                       |
| ----------------------- | -------- | ------------------------------------------------------------- |
| `SARPBC_API_URL`        | yes      | API base URL, for example `http://localhost:3001`             |
| `REPLAY_WORKER_TOKEN`   | yes      | Shared secret, the same value as the API's                    |
| `BALLCHASING_API_KEY`   | yes      | Ballchasing key, sent raw in `Authorization` (no `Bearer`)    |
| `POLL_INTERVAL_SECONDS` | no       | Pause after an empty claim or an unreachable API (default 60) |

The worker never holds R2 credentials: the API presigns each transfer.

## Development

The toolchain is pinned in `rust-toolchain.toml`.

```sh
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
cargo build --release --locked

# Print the analysis of any replay file
cargo run --release --example analyze -- tests/fixtures/soccar-3v3.replay

# Run against a local API
SARPBC_API_URL=http://localhost:3001 REPLAY_WORKER_TOKEN=… BALLCHASING_API_KEY=… cargo run --release
```

The image builds from the repository root:
`docker build -f apps/replay-worker/Dockerfile .` (about 92 MB). `Dockerfile.dockerignore`
sends only the crate's manifest, lockfile and sources.

## Statistics (parser version 2)

`PARSER_VERSION` in `src/analysis/mod.rs` identifies these definitions. Bump it whenever a
number would change, so that the API can analyse stored replays again.

Unless noted otherwise, a statistic counts **live play** only. Live play starts at the first
touch after a kickoff (`bBallHasBeenHit` turning true). It stops at a goal (`ReplicatedScoredOnTeam`
or a team score change), at the next kickoff reset, or at any game state change, such as the
end of the match. Each frame is weighted by its `delta`. Replays re-send every attribute
periodically, so only value changes count. Coordinates are in Unreal units. Blue defends
negative y (goal line at y = −5120), and orange defends positive y. Each side is seen from its
own goal.

| Field                                            | Definition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `team`                                           | 0 blue, 1 orange, in the replay's orientation                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `secondsPlayed`                                  | Sum of `TAGame.PRI_TA:TotalGameTimePlayed` over the player's replication infos; otherwise the player's live time                                                                                                                                                                                                                                                                                                                                                                                                          |
| `score`                                          | Highest `TAGame.PRI_TA:MatchScore`; otherwise the header `Score`                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `touches`                                        | A ball rigid-body update whose velocity differs from the previous update's, after gravity (−650 uu/s²), by at least 150 uu/s, with the nearest car's centre within 300 uu. A change of `TAGame.Ball_TA:HitTeamNum` that no detected touch explains in the last 0.15 s also counts a touch for the nearest car of that team within 500 uu. Contacts of the same player within 0.15 s are one touch. Bounces off the walls or the floor have no car nearby and do not count. Updates more than 0.5 s apart are not compared |
| `aerialTouches`                                  | Touches with both the ball and the car centre above 300 uu                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `kickoffFirstTouches`                            | The first touch after each kickoff: the nearest car of the team the hit team names in that frame (or the nearest car when the frame names none)                                                                                                                                                                                                                                                                                                                                                                           |
| `possessionSeconds`                              | Live time from the player's touch until another player's touch or the end of live play                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `averageBoost`, `secondsZeroBoost`               | Boost from `CarComponent_Boost_TA:ReplicatedBoost` (or the older `ReplicatedBoostAmount`), 0–255 scaled to 0–100, time-weighted over live play; time at 0                                                                                                                                                                                                                                                                                                                                                                 |
| `bigPads`, `smallPads`, `stolenBigPads`          | Each change of a pad's `NewReplicatedPickupData` counter that names a collecting car, during the whole match, kickoffs included. A pad is big when the car is within 350 uu (ground distance) of a 100-boost pad at (±3072, ±4096) or (±3584, 0). A big pad is stolen when it lies strictly in the opponent half                                                                                                                                                                                                          |
| `averageSpeed`, `secondsSupersonic`              | Car speed time-weighted over live play; time at 2200 uu/s or faster                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `secondsInAir`                                   | Time with the car centre above 100 uu; a car resting on the ground sits near 17. **Wall driving counts**                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `secondsDefensiveThird`, `secondsOffensiveThird` | Time with the car's y beyond one third of the field (±1706.7) on its own or the opponent side                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `secondsBehindBall`                              | Time with the car between the ball and its own goal along y                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `secondsLastDefender`                            | Time as the team's deepest car; nobody is counted while two cars are equally deep                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `demolitionsTaken`                               | Distinct demolitions (deduplicated by impact velocities) that destroyed the player's car with another player credited                                                                                                                                                                                                                                                                                                                                                                                                     |
| `heatmap`                                        | 720 integers: live tenths of a second per cell of a 24 × 30 grid (cells of about 341 × 341 uu), row-major (index = row × 24 + column). Seen from the player's own goal: orange positions are rotated 180°, row 0 is the opponent end and column 0 the player's left (+x for blue). Positions in a goal or beyond a wall clamp into the edge cells. Each cell is rounded once, so the sum is within a few tenths of the player's live time                                                                                 |

The API already stores goals, assists, saves, shots and demolitions from Ballchasing, so the
result does not repeat them. The worker still counts inflicted demolitions, for its own tests.
Bots and spectators are skipped. Players come from the header's `PlayerStats`. A player found
only in the network stream is added. Replication infos of the same account (reconnections)
are merged.

### Known limitations

- Touches are a heuristic. The worker sees replicated states about 30 times a second, so
  dribbles and contacts close together can merge, and a wall bounce close to a car can count.
  The calibration was done by inspecting frames, not against a reference. Totals sit around
  190–200 per 5-minute 3v3 game, with 20–40 touches per player.
- `secondsInAir` includes wall driving, and aerial touches include high wall touches.
- Pads come from the modern `NewReplicatedPickupData` attribute. Replays older than that
  attribute (around 2018) report 0 pads.
- Boost from replays that replicate neither boost attribute counts as unknown: `averageBoost`
  and `secondsZeroBoost` are 0.

## Measurements

Release build on a desktop CPU (Windows, x86-64). Parsing and analysis together take about
20–30 ms per replay. The validation replays are public test assets of the boxcars repository
(MIT licence). The committed fixture `tests/fixtures/soccar-3v3.replay` is boxcars'
`assets/replays/good/rl-256.replay`.

| Replay   | Mode, year       | File    | Frames | Parse + analysis | boxcars JSON with frames | Result JSON |
| -------- | ---------------- | ------- | ------ | ---------------- | ------------------------ | ----------- |
| `rl-256` | 3v3 soccar, 2025 | 2.18 MB | 7,249  | 24 ms            | 24.3 MB                  | 3.0 KB      |
| `b195b`  | 3v3 soccar       | 2.21 MB | 7,519  | 24 ms            | 24.4 MB                  | 3.0 KB      |
| `rlcs2`  | 3v3 RLCS, older  | 1.62 MB | 10,664 | 21 ms            | 18.0 MB                  | 3.0 KB      |
| `tourny` | 3v3, older       | 1.50 MB | 10,275 | 20 ms            | 16.8 MB                  | 3.0 KB      |

The analysis never stores frames. The result sent per replay is about 3 KB, roughly 0.15 % of
the file and 0.01 % of the decoded frames.

Kickoffs check out on all four replays: 3 on `rl-256` (1–2, the last goal ended the match),
6 on `b195b` (2–3), 4 on `rlcs2` (2–1) and 7 on `tourny` (4–2).

Fixture (`rl-256`, 304.7 s, 1–2), per player:

| Team | Player   | Score | Touches | Aerial | Kickoff 1st | Possession s | Avg boost | Big / small / stolen big | Avg speed | Supersonic s | Air s | Def / Off third s | Behind ball s | Last defender s | Demos taken |
| ---- | -------- | ----- | ------- | ------ | ----------- | ------------ | --------- | ------------------------ | --------- | ------------ | ----- | ----------------- | ------------- | --------------- | ----------- |
| 0    | peach    | 380   | 33      | 8      | 0           | 46.5         | 56.6      | 18 / 73 / 4              | 1630      | 54.5         | 81.5  | 146.1 / 55.6      | 219.7         | 113.3           | 0           |
| 0    | sean k.  | 389   | 35      | 17     | 1           | 63.0         | 48.6      | 18 / 80 / 2              | 1587      | 62.7         | 104.0 | 142.2 / 59.7      | 208.3         | 114.8           | 0           |
| 0    | Foam     | 292   | 30      | 17     | 1           | 53.6         | 48.8      | 19 / 62 / 3              | 1590      | 64.8         | 103.7 | 130.5 / 82.6      | 175.1         | 76.6            | 1           |
| 1    | sanzo\*  | 387   | 39      | 24     | 1           | 54.5         | 52.2      | 20 / 69 / 3              | 1674      | 66.9         | 98.6  | 110.3 / 84.9      | 214.3         | 86.3            | 0           |
| 1    | flashkep | 450   | 36      | 12     | 0           | 44.4         | 49.9      | 15 / 72 / 2              | 1617      | 62.7         | 80.8  | 107.7 / 93.7      | 206.2         | 77.1            | 1           |
| 1    | Moss     | 343   | 18      | 7      | 0           | 42.7         | 53.5      | 16 / 76 / 3              | 1510      | 64.2         | 81.1  | 139.5 / 74.3      | 231.5         | 141.3           | 2           |
