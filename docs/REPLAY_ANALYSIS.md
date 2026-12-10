# Replay analysis

Ballchasing gives five numbers per player and game (goals, assists, saves, shots, demolitions). The sarpbc.org rating needs more: touches, possession, boost, speed and positioning. A separate worker, `apps/replay-worker` (Rust, [boxcars](https://github.com/nickbabcock/boxcars)), downloads each replay file once, measures these per player and sends them back to the API. The API never waits for it.

## Storage decision

- **Replay files are kept** in R2 under `replays/<ballchasingId>.replay`. A file is the only source a new statistic or a fixed definition can be computed from, and Ballchasing only serves it at about 54 files an hour (measured on the regular tier, see [GAME_STATS.md](GAME_STATS.md)). Keeping it means a re-analysis never downloads it again.
- **Derived statistics are stored** in PostgreSQL, as 19 nullable columns and a `heatmap` (JSON) on `match_game_player`. They stay `null` until a replay is analysed.
- **Decoded frames are never stored.** The full boxcars JSON of a game is 17 to 25 MB, against 3 KB for the result.

Measured volumes:

| Replay           | File    | Frames | Parse and analysis | Full frames JSON | Result |
| ---------------- | ------- | ------ | ------------------ | ---------------- | ------ |
| 3v3, 2025        | 2.18 MB | 7,249  | 24 ms              | 24.3 MB          | 3 KB   |
| 3v3              | 2.21 MB | 7,519  | 24 ms              | 24.4 MB          | 3 KB   |
| 3v3, older build | 1.62 MB | 10,664 | 21 ms              | 18.0 MB          | 3 KB   |

A replay is 1.5 to 2.2 MB, so about 2 GB per 1,000 replays. An event of 200 best-of-5 series is about 800 replays, under 2 GB. The PostgreSQL side adds about 3 KB per player row, mostly the heatmap: about 15 MB for such an event. Parsing takes milliseconds; the Ballchasing download is the only bottleneck, so an event of 800 replays takes about 15 hours the first time and minutes to re-analyse.

The R2 bucket is also served through `R2_PUBLIC_BASE_URL`. When that domain exposes the whole bucket, the files under `replays/` can be read by anyone who guesses a Ballchasing id. They are the same files Ballchasing serves publicly.

## Queue

The repository keeps no queue service: jobs are rows of `replay_analysis` (one per `match_game_replay`, cascading with it), handed out by the API.

- **Queueing.** Saving a game queues each of its replays. Staff queue an event's older replays from the event page in the admin app (`POST /events/:id/replay-analysis`, `{ reanalyse }`, `202`) or with the MCP tool `queue_replay_analysis`. A replay without a job and a failed job are queued; with `reanalyse`, analysed replays too, which then read the stored file. `GET /events/:id/replay-analysis` (and `get_replay_analysis`) returns the counts per status, the replays not queued, the stored files and bytes, and the latest 20 failures. Both need `tournaments.manage`.
- **Order.** Jobs are claimed oldest queue first, so queuing one event after another finishes them in that order.
- **Claim.** `POST /replay-analysis/claim` leases one job for one hour (`FOR UPDATE SKIP LOCKED`, so several workers never share a job) and returns a presigned R2 URL: a download when the file is stored, an upload otherwise. The worker never holds R2 credentials. `204` means no job.
- **Result.** `POST /replay-analysis/jobs/:id/result` stores the statistics and marks the job `done`. Each parsed player is paired with one stored row by platform id, then exact name, then normalised name, and only when exactly one row is left to pair. A row without a pair stays `null`. A replay where no player pairs fails for good.
- **Failure.** `POST /replay-analysis/jobs/:id/failure` with `{ leaseId, error, retryable }`. A retryable failure is queued again after 5 minutes, doubling up to 6 hours, for at most 5 attempts. A lease that expires counts as an attempt; one that expires on the last attempt fails the job.
- **Lease.** Every report carries the lease id. A report for a lease the job no longer holds answers `409`, and the worker moves on.
- **Authentication.** The worker routes accept only `Authorization: Bearer $REPLAY_WORKER_TOKEN`, compared in constant time. Without the variable, every worker call is refused.

The worker's own behaviour (Ballchasing spacing and backoff, report retries, logs) and the definition of every statistic are in [apps/replay-worker/README.md](../apps/replay-worker/README.md). Its `PARSER_VERSION` is stored on each job; bump it whenever a number would change, then queue events again with `reanalyse`.

## Heatmaps

Each analysed player row holds a heatmap: the live-play time spent in each cell of a 24 × 30 grid of the pitch (about 340 Unreal units per cell, the goal interiors folded into the end rows), in tenths of a second. It is seen from the player's own goal, so an orange player's map is turned round and every map adds up across games and sides. The worker defines it in its README (parser version 2).

- `GET /matches/:id/heatmaps` returns the analysed players of each game, a game cut into several replays summed per account. The match page shows them under each team's table, for the selected game or the whole match.
- `GET /player/:id/heatmap` sums a player's rows over one stage (`stage`), one event (`event`) or the career under the stats filter (`period`, `format`, `venue`), counting only redistributable stages like the leaderboards. The stage and event stats pages show it for a chosen player, and the player page under its career stats.

Replays analysed with parser version 1 have no heatmap: queue their events again with `reanalyse`.

## Rating (version 0)

Tournament player stats carry a `rating`, computed on read from the rows that have analysed statistics. For each player, each component is the player's rate per second played divided by the rate of every analysed player of the same request; the rating is the weighted sum, so 1.00 is the average player of that tournament.

| Component          | Weight |
| ------------------ | ------ |
| Goals              | 0.25   |
| Saves              | 0.20   |
| Assists            | 0.15   |
| Shots              | 0.10   |
| Touches            | 0.10   |
| Possession seconds | 0.10   |
| Demolitions        | 0.05   |
| Stolen big pads    | 0.05   |

A player under 10 analysed minutes has no rating (`null`), and so has every player of a tournament without analysed replays. The weights are a first guess, to be tuned against staff judgement once a few events are analysed. Career stats carry no rating.

## Deployment

1. Set `REPLAY_WORKER_TOKEN` on the API: at least 32 visible ASCII characters, for example `openssl rand -hex 32`.
2. Run the `apps/replay-worker` image with `SARPBC_API_URL`, the same `REPLAY_WORKER_TOKEN` and `BALLCHASING_API_KEY`. One instance is enough; the Ballchasing limit is per key.
3. Queue events one at a time from the admin app, most important first, and follow their progress there.
