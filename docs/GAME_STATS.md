# Game stats pilot

Stats fans leave a sarpbc.org match page for Ballchasing or Octane. The pilot shows per-game player stats on the match page. Success metric: the share of finished matches, in events with a Ballchasing group, that have stats attached.

Scope: goals, saves, assists, shots and demolitions inflicted, per player and per game, and a rating per player and stage or event, imported automatically once staff give an event its Ballchasing group. Out of scope: rankings, fantasy and notifications. Touches, possession, boost, speed and positioning come from the replay files, measured by a separate worker (see [REPLAY_ANALYSIS.md](REPLAY_ANALYSIS.md)).

## Flow

1. A staff member with `tournaments.manage` (admins only) pastes the event's Ballchasing group link or id on the event page in the admin app (`PUT /events/:id/stats-group`, `{ group }`, or `null` to clear it). One group serves the whole event: its child groups may split it by day ("Day 1", "Day 2") or by stage ("Group Stage", "Playoffs"), in any depth, and every replay is matched against the matches of all the event's stages, so the folder layout does not matter.
2. Saving a group records a `pending` import and runs it in the same process, which imports every match already finished. Afterwards an import starts on its own (see Automatic import), and `POST /events/:id/stats-imports` starts one at once (`202`). `GET /events/:id/stats-imports` returns the group and the latest five imports; the admin pages poll it every 3 seconds while an import is `pending` or `running`. The event page shows the whole report, and each stage page the replays placed on its matches plus those placed on no match.
3. The API lists the group's replays and the replays of every nested child group, page by page.
4. Each replay is matched to a game of one of the event's matches from the list metadata alone (see Matching). A game cut by a crash and restarted has one replay per segment. Only matched games that are not already stored are requested in detail, every segment before the save.
5. `GET /api/replays/{id}` returns the stats Ballchasing computed. The import fails a game when a request or a response validation fails (`fetch_failed`), when a replay's `status` is not `"ok"` (`replay_not_ready`), when its team goals do not add up to the list (`score_mismatch`), or when a team has no players (`player_mismatch`). The list score of a restarted replay carries the goals scored before the crash, while its detail counts only its own goals. The check therefore compares the list score of segment k with the sum of the detail goals of segments 1 to k; for a game of one replay this is the plain comparison. A failure fails every segment of the game with the same reason.
6. The game, its replays, one row per player per replay and the platform links they teach (see Players) are saved in a single transaction (`save_failed` otherwise).
7. The report lists every replay as imported, already imported (at the match and number where it is stored), unmatched (with the reason) or failed (with the reason). An unmatched or failed replay placed on a match also carries that match and the team on the blue side.

## Automatic import

- **After a match.** `MatchDecided` (staff result, PandaScore sync or pick'em winner) starts an import of the match's event when the event has a group and the match is decided, not forfeited, without stats and finished within the last 3 days.
- **Late uploads.** Every 15 minutes, each event with a group and such a match gets an import, since replays often reach Ballchasing after the match.
- **Spacing.** A PandaScore re-sync republishes `MatchDecided` for every decided match, so an automatic import never starts within 10 minutes of the event's previous one, nor while one is running. A match older than 3 days without stats is left to staff (`Import Now`).
- **Group change.** When staff change the group while an import runs, a new import of the new group starts when it ends.
- **Retention.** Each import keeps only the event's latest five; older reports are deleted.
- Without `BALLCHASING_API_KEY`, the automatic import does nothing.

Running the same group again is safe. `match_game_replay.ballchasing_id` is unique, and replays that are already stored are skipped before their details are requested, unless a row lacks its Ballchasing stats (see Rating).

## Staff corrections

The import can refuse a replay or, rarely, attach it to the wrong game. Staff with `tournaments.manage` correct it under the tournament's stats import in the admin app, or through the MCP tools below. Both use the same application service.

- **Attach.** `POST /tournaments/:id/stats-games` with `{ matchId, replay, gameNumber, blueParticipantId }`. `replay` is a Ballchasing replay link or id (a UUID). Each unmatched or failed replay of the report offers this action, prefilled with the match, the game number and the blue team when the report knows them. A manual attach is a deliberate override: it skips the team, date and series rules. It still refuses a match outside the tournament, a blue team that is not one of the match's two participants, a game number below 1 or above `numberOfGames` when the format is known, a number that already has stats, a replay already attached anywhere (the error names the game, the teams and the tournament) and a replay Ballchasing has not processed or that has no players on one side. Ballchasing is called before the save transaction opens, and players are linked as in the import (platform links, roster names, learning). The date and Rocket League replay id come from the replay detail.
- **Add a replay.** `POST /tournaments/:id/stats-games/:matchId/:number/replays` with `{ replay, blueParticipantId }` adds a replay after the last replay of a stored game, for a game cut by a crash that the import did not group. The admin offers it on each stored game, and on an import replay attached to a game that already has stats. It refuses the same cases as an attach where they apply (a replay attached anywhere, not processed or without players on one side, a blue team outside the match) and a game without stats. It skips the score check, since staff vouch for the replay, and clears the replay's exclusion.
- **Remove.** `DELETE /tournaments/:id/stats-games/:matchId/:number` deletes one game with its replays and player rows, and records each Ballchasing replay id in `match_game_exclusion`, in one transaction. `DELETE /tournaments/:id/stats-games/:matchId/:number/replays/:replayId` removes one replay of a game that has several and excludes it; it refuses the game's only replay, which is removed with its game. The admin lists the games stored per match with their replays (`GET /tournaments/:id/stats-games`) and asks for confirmation before removing a game or a replay.
- **Exclusion.** A later import reports an excluded replay as `excluded_by_staff`, never fetches it and leaves it out of its series, which then counts it as absent: the remaining games of that match may report `incomplete_series`. Another upload of the same Rocket League replay id is reported as `duplicate_replay`, so a removed game cannot come back under a new replay id. Attaching or adding an excluded replay manually clears its exclusion in the save transaction.

## Matching

The matching code is pure domain code in `apps/back/src/match-stats/domain/replay-matching.ts`. The tests in the same folder cover name variants, substitutes, rematches, same-day series and ambiguous cases. A replay is attached only when every step below agrees. Otherwise it stays unmatched, with its reason.

- **Teams.** A replay side identifies a match participant when a majority of its players match the participant's tournament roster. A side with fewer known players also counts when the in-game team name matches the team and at least one player matches. Team names alone are enough only when the participant has no known roster. A side must not match the opposing roster. Names ignore case, accents and punctuation. Team tags around player names ("KC Vatira", "zen_rl") are tolerated. Team names also match by acronym ("KC" for Karmine Corp) or containment, ignoring words such as "Team" or "Esports".
- **Date.** The replay must fall between one hour before the match's `beginAt` and one hour after its `endAt`, or six hours after `beginAt` when there is no end. When the replay has no timezone, the window widens by 14 hours on each side. When several windows fit, as in an upper final and a grand final on the same day, the replay goes to the latest match whose `beginAt` has passed, so a late game of the upper final never moves to a grand final that has not begun. When none has begun, the one-hour early start cannot tell the matches apart and the replay is ambiguous. Equal start times are ambiguous, and so are overlapping windows when the replay date has no timezone.
- **Series.** Only finished matches with a recorded series score receive stats. A match is finished when its status is `finished` or it has an `endAt`, the same rule as the rest of the site. Replays placed on any other match are held back as `match_not_finished`, and a later run attaches them once the result is in. All replays placed on a match are ordered by date.
- **Split games.** Within one match, replays whose title holds `G<x>.<y>` (for example "MAJOR_2 J KC vs FUT G1.1" and "G1.2" at the 2026 Paris Major) and share the same `G<x>` are the segments of one game, ordered by `y` then date. A replay without that pattern, or alone under its `G<x>`, is a game of one segment. The series rules below count games, not replays, and a game's winner comes from the list score of its last segment, which is cumulative.
- **Series rules.** The series is rejected when a game ends in a draw, when there are more games than the format allows, or when the game winners contradict the recorded score. With fewer games than in the score, the game order is unknown and the series is held back as `incomplete_series`. Game numbers follow the date order of each game's first segment, and a match holds one game per number. A match that already holds stats from other replays is never mixed (`match_has_other_stats`), which covers a game staff attached from outside the group.
- **Stored games.** The import never renumbers, moves, replaces or deletes a stored game. A stored replay is reported where it is stored. It counts in the series of the match it is stored on, and is absent from any other match it would fit, for example after staff attached it elsewhere. When a stored game's number differs from its date order, as after a manual attach under another number, the other replays of that match report `match_has_other_stats`. A split game is stored when all its segments are stored in the same game; when only some are, the others report `match_has_other_stats`.
- **Duplicates.** Two uploads with the same Rocket League replay id keep the earlier one. An upload that shares its Rocket League replay id with a stored or excluded replay is a duplicate, whichever came first.
- **Players.** Every stat row keeps the in-game name, the platform and the platform id. It links to a sarpbc.org player in this order:
  1. A platform link (`player_platform_link`, unique on platform and platform id) wins, even when the player is not on the roster, which covers stand-ins.
  2. Otherwise, a single player on the participant's tournament roster whose name matches.
  3. Otherwise the row stays unlinked, and the match page shows the in-game name as plain text. Identity is never inferred by elimination.
- **Learning.** When step 2 links a row that has a platform id and no platform link exists yet, the import creates the link and links every earlier unlinked row of that account, in the game's transaction. An existing link is never replaced automatically, and a later name match that disagrees leaves it unchanged. The risk: a wrong unique name match teaches a wrong link, which then applies to every later import of that account. Staff correct it with the admin action below.
- **Renamed players.** The live import of the 2026 World Championship left 79 of 1,224 rows unlinked because Ballchasing's name differed from the roster: `justin.` (`jstn`), `Racer` (`kofyr`), `Aztr` (`AztromicK`), `Cata` (`Catalysm`) and `yan` (`yanxnz`), each with a known Steam id. Staff link them once in the admin app: under the tournament's stats import, "Unlinked players" lists each unlinked account of the tournament with its latest name, team and game count (`GET /tournaments/:id/stats-players`). The player list offers the team's roster first, then the tournament's other rosters, for a stand-in. Choosing a player sets the account's link, replacing any previous one, and repoints every stat row of that account, in all tournaments, in one transaction (`PUT /tournaments/:id/stats-players/link`). "Linked accounts" lists the accounts already linked, with their in-game name and player, and a change action that corrects a wrong learned link the same way.
- **Merges.** A player merge moves the duplicate's stat rows and platform links to the kept player in the merge transaction. Deleting a player deletes its platform links and unlinks its stat rows.

## Ballchasing API

Facts from the [official API documentation](https://ballchasing.com/doc/api):

- **Authentication.** The `Authorization` header holds the raw key, with no `Bearer` prefix. The key comes from `BALLCHASING_API_KEY` and is never committed. Without a key the import endpoint answers with an actionable error.
- **Endpoints used.** `GET /api/groups/{id}` checks that the group exists. `GET /api/replays?group=&count=200` lists the replays directly in a group, and `GET /api/groups?group=&count=200` lists its child groups. Both follow the `next` link. `GET /api/replays/{id}` returns one replay's details and stats. A `next` link outside `https://ballchasing.com/api/` is refused, so the key never leaves that host.
- **List fields used.** For each replay: `id`, `rocket_league_id`, `replay_title`, `date`, `date_has_tz`, `blue`/`orange` `name` and `goals`, and the players' `name`. `goals` is absent when it is zero.
- **Detail fields used.** `status`, `<side>.stats.core.goals` for the team score, and for each player `name`, `id.platform`, `id.id`, `stats.core.goals`, `assists`, `saves`, `shots` and `stats.demo.inflicted` (stored as demolitions), and `end_time` minus `start_time` (seconds played; null when either is missing). The whole `stats` object of each player is kept for the rating. The detail endpoint spells the timezone flag `date_has_timezone`, the list `date_has_tz`. The import reads the date from the list; a manual attach reads `date`, `date_has_timezone` and `rocket_league_id` from the detail. Ballchasing omits some zero values, so a number missing inside a present stats object counts as 0. A player without `stats`, `stats.core` or `stats.demo`, or a team without `stats.core`, fails the game with `fetch_failed` rather than storing a false zero.
- **Source check.** On 5 games compared during a live test, all 125 values (five stats for every player) were identical between the boxcars parser this PR first used and `GET /api/replays/{id}`, demolitions included.
- **Rate limits** (calls per second, then per hour where capped):

| Endpoint                   | Regular          | Gold               | Diamond            | Champion    | Grand Champion |
| -------------------------- | ---------------- | ------------------ | ------------------ | ----------- | -------------- |
| `GET /replays` (list)      | 2/s, 500/h       | 2/s, 1,000/h       | 4/s, 2,000/h       | 8/s         | 16/s           |
| `GET /replays/{id}`        | 2/s, 1,000/h     | not checked        | not checked        | not checked | not checked    |
| `GET /groups`, `/groups/x` | 2/s, 500–1,000/h | 2/s, 1,000–2,000/h | 4/s, 2,000–5,000/h | 8/s         | 16/s           |

The client spaces calls for the regular tier: 500 ms between calls of each kind (list, group, replay details). On `429` it waits for a positive `Retry-After`. A missing or `0` value gets an exponential backoff instead: 1 second, then doubling up to five retries (1, 2, 4, 8 and 16 seconds), capped at 30 seconds. After the fifth retry the game fails with `fetch_failed`, and the report keeps going. Rerunning resumes where it stopped.

One detail call per replay makes 1,000 calls an hour enough for about 200 best-of-5 series on the regular tier, before the list and group calls, which have their own limits. A tournament above that needs a second run after the hour, or a patron key.

Every automatic run lists the whole group again: for a group of ten child folders, about 12 group calls and 11 list calls. At one run per 10 minutes per event, that is about 70 of each an hour for a live event, so a regular key covers about six live events at once; detail calls are made only for new games.

The `429` behaviour that motivated this choice was measured on the replay file endpoint (`GET /replays/{id}/file`), on the regular tier, during the live test: from about the third file it answered `429` with `retry-after: 0`, and the earlier flat 60-second cooldown gave about 54 files an hour. The detail endpoint's behaviour under load has not been measured.

- **Replay availability (RLCS).** Ballchasing has only what someone uploaded. Nothing guarantees that a tournament's replays exist, or when they appear, and this pilot has not checked a real RLCS group. Groups can be private, and a private group answers `404` to other keys. The pilot therefore relies on a staff member finding or building one group per event, whose child groups may hold its days or stages. Ballchasing's "pro" tag is never used.

## Storage

No specialised database is needed. Volumes are tiny: a 3v3 game is six rows, and a full RLCS split is a few thousand. Aggregates such as per-player totals, averages per game, or per tournament are plain SQL `SUM`/`GROUP BY` over integer columns, with indexes on `match_id`, `replay_id` and `player_id`. The pilot uses the existing PostgreSQL and MikroORM:

- `match_game`: one row per game. It holds the match, the game number (unique within the match) and the blue and orange participants. It cascades with its match. The game's score is the sum of its replays' goals and its date is its first replay's date, both derived on read.
- `match_game_replay`: one row per Ballchasing replay of a game, 1 to n per game. It holds the game, the 1-based position (unique within the game), the unique `ballchasing_id`, `rocket_league_id`, `played_at` and the goals scored in that replay. It cascades with its game.
- `match_game_player`: one row per player per replay. It holds the replay, the side, the in-game name, the platform and platform id, a nullable `player_id` (set to null if the player is deleted), five integer columns from Ballchasing, the nullable `seconds_played` and the player's whole Ballchasing `stats` object as nullable JSON (`ballchasing_stats`), and 16 nullable columns and a nullable JSON heatmap from the replay worker. A game counts once per player however many replays it has.
- Goals and sides are stored in the game's orientation, set by its first replay. A replay whose blue team is the game's orange participant has its goals and its rows' sides swapped when it is saved.
- `player_platform_link`: one row per game account (`platform`, `platform_id`, unique together) with its `player_id`. It cascades with the player. The `player` table itself stores no platform id.
- `match_game_exclusion`: one row per Ballchasing replay id that staff removed, so the import leaves it out. A manual attach of that replay deletes the row.
- `event_ballchasing_group`: the Ballchasing group of an event, one row per event, cascading with it.
- `match_stats_import`: one row per import of an event, the latest five kept. It holds the group, the status, the progress and the JSON report of the import. The report is an operational log, not queryable stats.

Match games were not modelled before. The match only stored the series score and per-game VOD links in JSON. This replaces the earlier `MatchReplay.statsJson` blob with relational rows, so the stats can be aggregated later without a migration.

## Rating

Every stat line carries a `rating`: each game of a match, a stage or event's player rows, and a player's career and events. It is computed on read from the rows that hold Ballchasing's stats and play time, and estimates the goals per 5 minutes a player adds over an average one. It is the mean of three estimates:

- **Plus-minus.** Goals plus half the assists, minus the goals conceded while the player was the last defender (`positioning.goals_against_while_last_defender`).
- **Predicted goal difference.** The goal difference the player's stats predict for a team. The weights come from a ridge regression of each team's goal difference per 5 minutes on its stats, over the 13 events below; it explains about two thirds of the differences between teams.
- **Team.** A third of the team's goal difference per 5 minutes while the player was on the pitch, plus a third of the average strength of the opponents faced. A team's strength is its goal difference per 5 minutes over the rated games of the event, so it changes as games of the event are imported.

| Predicted goal difference stat | Goal difference per extra unit |
| ------------------------------ | ------------------------------ |
| Shots                          | 0.26                           |
| Saves                          | 0.139                          |
| Seconds behind the ball        | 0.0157                         |
| Seconds in the offensive third | 0.00505                        |
| Small boost pads stolen        | 0.00111                        |
| Demolitions taken              | -0.032                         |

Each stat counts as its rate per 5 minutes minus a fixed baseline rate, so the impact of an average player is 0 and the rating, `1 + 0.449 × impact`, is 1.00. The scale gives a standard deviation of about 0.15. The baselines are what an average player does per 5 minutes of a 3v3 game over every RLCS Major and World Championship from the 2023 Winter Major to the 2026 World Championship and the 2027 Kick-Off, from the cumulative stats of each Ballchasing group, regional qualifiers excluded. Those cumulatives do not hold `end_time` minus `start_time`, the play time the rating divides by, so it is taken as the time spent in the three thirds of the pitch times 1.0143, the ratio measured replay by replay on the 2026 World Championship (1.0147) and the 2027 Kick-Off (1.0138). The constants live in `domain/rating.ts`; changing them is a new version of the rating.

On the six of those events whose games were checked one by one, a player's rating correlates at 0.91 with their team's strength, at 0.69 with their rating at the next event, and at 0.61 with the strength of the next team of a player who changed teams. In-game score was left out because it adds nothing to goals and shots, and saves count only through the predicted goal difference, since a team that saves a lot is under pressure. On the 2027 Kick-Off, zen, Vatira, Atow and Nwpo rate highest.

Only 3v3 games are rated, since the baselines say nothing about 1v1 or 2v2; other formats show no rating. The inputs add up linearly, so the rating of several games is the average of their ratings weighted by play time, which is how the match page rates a series; a game rates a player only when every replay of it holds their stats. A line without rated play has no rating (`null`). The stats tables show it as the first column when a row has one, and the tournament tables sort by it.

The API returns the rating unrounded and the play time of a game as stored; the pages round to two decimals when they display it. The sums behind a rating are exact: Postgres adds integers and `numeric` values, never floats, so the same rows give the same rating whatever the order they are read in. The five Ballchasing figures the rating reads are stored generated columns of `match_game_player`, each the `numeric` value of its path in `ballchasing_stats`, with `has_ballchasing_stats` beside them, so the stats queries never read the whole object. Play time is stored as a `real`, 7 significant digits, at import.

Each row keeps the whole Ballchasing `stats` object of the player (`ballchasing_stats`), so a new version of the rating needs no new request. Rows imported before it lack it. Running an event's import again requests the detail of every stored replay with a row lacking it and fills it with the play time, matching rows by platform account, else by name; the report still lists them as already imported.

## Replay files

This PR first downloaded each `.replay` file and parsed it with a Rust CLI inside the API process (PR #242, commit `a4bf6537`). The owner replaced it after the live test: file downloads were the bottleneck, and Ballchasing's own stats matched the parser on every value compared. The five stats above therefore still come from Ballchasing. The statistics Ballchasing does not compute now come from `apps/replay-worker`, a separate process that keeps each file in R2 (see [REPLAY_ANALYSIS.md](REPLAY_ANALYSIS.md)).

## Display and licensing

The match page shows a "Game Stats" section when a match has imported games, with a game switcher and a link to each replay on Ballchasing for attribution ("Replay 1", "Replay 2" for a game split over several replays). Without games, the page is unchanged. A linked row shows the sarpbc.org player's name with a link to their profile, not the in-game name. The stats ride on the existing `GET /matches/:ref` response used by the site, which carries no platform ids, and no other public API exposes them. MCP has staff tools that manage imports, games and player links under `tournaments.manage` (see [MCP.md](MCP.md)); they do not make the stats public, and no public or read-only MCP tool returns them. No Epic assets are used, and Liquipedia and BLAST.tv are never sources.

## What remains

- A live import of the 2026 World Championship stored 1,224 player rows, 79 of them unlinked, which motivated platform links. Platform links have not yet been exercised against that live data.
- Pilot runbook: choose the event, build or find its group, set it, review unmatched replays and measure coverage.
- Possible later work: an in-app retry for a single replay and aggregated player stats.
