# MCP server

Staff AI assistants can call the sarpbc.org API through a [Model Context Protocol](https://modelcontextprotocol.io) server mounted on the NestJS backend.

|               |                                                                                                    |
| ------------- | -------------------------------------------------------------------------------------------------- |
| **Endpoint**  | `https://api.sarpbc.org/mcp` (local: `http://localhost:4001/mcp`)                                  |
| **Transport** | Stateless Streamable HTTP (`POST` only)                                                            |
| **Auth**      | OAuth 2.1 sign-in with a staff account. The client discovers it from the server; no token to copy. |

## Client configuration

Add `https://api.sarpbc.org/mcp` as a remote MCP server (a custom connector, or a `url` entry with no headers):

```json
{
  "mcpServers": {
    "sarpbc": {
      "url": "https://api.sarpbc.org/mcp"
    }
  }
}
```

The first call opens a sign-in page on the admin app. Sign in with a staff account, then allow the client. The client keeps a refresh token and stays connected without a new sign-in.

## Sign-in

The server follows the MCP authorization spec:

- An unauthenticated call returns `401` with `WWW-Authenticate: Bearer resource_metadata="https://api.sarpbc.org/.well-known/oauth-protected-resource/mcp"`.
- The protected-resource metadata names the authorization server `https://api.sarpbc.org/auth`, whose metadata is at `/.well-known/oauth-authorization-server/auth`.
- Clients register themselves (dynamic client registration) and use the authorization code flow with PKCE. Private-use redirect schemes such as `cursor://` are accepted.
- Better Auth signs short-lived JWT access tokens for the `https://api.sarpbc.org/mcp` resource with the `sarpbc:mcp` scope; `offline_access` adds a refresh token.
- Login and consent pages live in the admin app (`/login`, `/oauth/consent`).

Every call rechecks the signed-in user's current staff role, so a role change applies at once and a user without a staff role is refused with `403`. The admin app → **MCP Connections** (`/mcp`) lists the clients you allowed; disconnecting one revokes its tokens immediately.

## Tools

The server sends the client short instructions on how to use it, and marks read tools `readOnlyHint` so a client can run them without asking. Results are compact JSON. Every tool ends its description with the permission it requires and is refused before it runs when the signed-in user's role lacks it. A player or team given as `idOrSlug`, or in `create_match` `teams`, is read as an id first when it is a UUID, then as a slug; any other value is a slug. Tool failures are logged with the tool name and user. A refusal the application words for staff (not found, invalid input, conflict) is returned as the tool error; any other failure returns a generic message and its detail stays in the server log.

### Chaining calls with `batch`

`batch` runs up to 200 tool calls in order in one request. Each step is `{ id?, tool, input }` and runs exactly like a direct call of its tool: same permission check, validation, logging and, for roster tools, a pending proposal. A string input value that is a whole `$<step id>.<path>` reference is replaced by that value of an earlier step's result, of any type: `"$stage.id"`, `"$stage.participants.0.id"`, `"$kc.entityRef"`. Unknown tools, duplicate step ids and references to a later or unknown step are refused before anything runs. The batch stops at the first failed step unless `continueOnError` is true, in which case a step that references a failed step fails too. Nothing already done is undone: the response gives each step's result or error and lists the steps not run, so the model resends only those.

A typical bracket: `create_tournament` with `id: "stage"`, then each `create_match` with `tournamentId: "$stage.id"`, team slugs and `previousMatches` pointing at `"$qf1.id"`, in one call.

Read tools (any staff role):

| Tool                    | Description                                                               |
| ----------------------- | ------------------------------------------------------------------------- |
| `search_players`        | Search players by name                                                    |
| `search_teams`          | Search teams by current or former name                                    |
| `list_team_aliases`     | A team's dated former names, oldest first                                 |
| `get_player`            | Player profile by slug or id                                              |
| `list_contracts`        | A player's contracts, oldest first, with roles                            |
| `get_team`              | Team profile and roster by slug or id                                     |
| `get_tournaments`       | List tournaments (`activeOnly`, `limit`)                                  |
| `get_tournament`        | Tournament detail with matches and participants                           |
| `get_matches`           | Live, upcoming or recently finished matches (`status`)                    |
| `get_tournament_prizes` | Prize distribution of a tournament stage                                  |
| `get_match_lineups`     | Players who played each side of a match                                   |
| `get_team_earnings`     | Team earnings by year, per currency                                       |
| `get_player_earnings`   | Player earnings by year, per currency                                     |
| `list_leagues`          | Leagues with id, name, slug and source                                    |
| `list_events`           | Events, newest first, with their stages                                   |
| `get_event`             | Event by id or slug with its stages and league                            |
| `get_player_history`    | Tournaments, trophies, stage awards and latest matches of a player        |
| `get_team_history`      | Tournaments, trophies and latest matches of a team                        |
| `get_match`             | One match with its lineups and per-game stats, by UUID or public number   |
| `list_transfers`        | Roster moves, newest first, filtered by team, player, type, role or dates |
| `get_player_stats`      | A player's career game stats, overall and per event and team              |
| `get_stats_leaderboard` | The /stats/players leaderboard, by period, dates, format, venue and teams |
| `get_records`           | The /records book of all-time records (`venue`)                           |
| `compare_players`       | Two careers side by side with their head-to-head (`era`)                  |
| `get_on_this_day`       | What happened on a calendar day in past years                             |

News tools (`news.manage`):

| Tool                  | Description                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| `list_news_articles`  | List articles including drafts                                                                   |
| `get_news_article`    | Full EN/FR article by slug or id                                                                 |
| `create_news_draft`   | EN/FR news draft using `:player` / `:team` / `:tweet` / `:matches` MDC tags (human must publish) |
| `update_news_article` | Patch an existing article (does not publish)                                                     |
| `list_news_notes`     | Staff review notes on an article, resolved ones included                                         |
| `add_news_note`       | Review note anchored on a verbatim passage of the EN or FR body, signed by the signed-in user    |
| `resolve_news_note`   | Resolve or reopen a review note                                                                  |
| `delete_news_note`    | Delete a review note the signed-in user wrote                                                    |

Write tools (staff permission required):

| Tool                    | Permission                                                                     | Description                                                                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create_match`          | `tournaments.manage`                                                           | Create a match with zero, one or two sides known, from participant ids and/or team ids or slugs, and its bracket feeders                                                      |
| `set_match_winner`      | `tournaments.manage`                                                           | Set match winner by participant id                                                                                                                                            |
| `update_match`          | `tournaments.manage`                                                           | Correct name, best-of length, score, status, dates or sides of any match (with a source on a PandaScore one), and bracket links of a manual match                             |
| `create_empty_bracket`  | `tournaments.manage`                                                           | Generate an empty 4, 8 or 16-team single-elimination bracket on a manual bracket stage                                                                                        |
| `set_match_game_vods`   | `tournaments.manage`                                                           | Replace the Twitch/YouTube VOD links of one game, with their ISO 639-1 language                                                                                               |
| `sync_pandascore`       | `tournaments.manage`                                                           | Discover PandaScore additions, refresh one tournament, import one by its PandaScore id, or link a manual tournament to its PandaScore stage instead of importing a duplicate  |
| `create_tournament`     | `tournaments.manage`                                                           | Create a manual tournament, as a stage of an existing event or with an event of its own                                                                                       |
| `update_tournament`     | `tournaments.manage`                                                           | Edit a manual tournament; on a synced one, correct name, tier, dates or league with a source, kept by the sync                                                                |
| `set_tournament_winner` | `tournaments.manage`                                                           | Set or clear a stage winner by participant id. A manual winner stays if the stage is later linked to PandaScore; a PandaScore correction needs a source and the sync keeps it |
| `set_source`            | `tournaments.manage`; `teams.manage` for a team, `players.manage` for a player | Record, replace or clear only the public source of a match, stage, event, league, team, player or stage award, PandaScore included                                            |
| `create_league`         | `tournaments.manage`                                                           | Create a league for manual events and tournaments                                                                                                                             |
| `update_league`         | `tournaments.manage`                                                           | Update a league; a PandaScore league's name or url needs a source and the sync keeps it                                                                                       |
| `create_event`          | `tournaments.manage`                                                           | Create an empty manual event, then attach tournaments with `eventId`                                                                                                          |
| `update_event`          | `tournaments.manage`                                                           | Rename an event or change its slug or league; a synced event's name or league needs a source and the sync keeps it                                                            |

Game stats tools (`tournaments.manage`). They operate the Ballchasing stats pipeline described in [GAME_STATS.md](GAME_STATS.md) through the same application services as the admin app. They are staff tools and do not make the stats public; no public or read-only tool returns stats or platform ids.

| Tool                         | Input                                                                                 | Description                                                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `set_game_stats_group`       | `eventId`, `group`                                                                    | Set an event's Ballchasing group link or id (or `null` to clear it); setting it imports every finished match right away                     |
| `import_game_stats`          | `eventId`                                                                             | Import the event's group now; returns its `id` and `status` (`pending`)                                                                     |
| `get_game_stats_import`      | `eventId`, `includeOutsideEvent?`                                                     | The event's group and latest import: status, progress, counts per outcome and the replays to review                                         |
| `list_unlinked_game_players` | `tournamentId`, `includeLinked?`                                                      | Game accounts without a sarpbc.org player (all accounts with `includeLinked`), plus every roster of the tournament                          |
| `link_game_player`           | `tournamentId`, `platform`, `platformId`, `playerId`                                  | Link an account to a player of any roster of the tournament and repoint all its stat rows                                                   |
| `attach_replay_to_game`      | `tournamentId`, `matchId`, `replay`, `gameNumber`, `blueParticipantId`, `addSegment?` | Staff override: attach a Ballchasing replay link or id to one game of a match; with `addSegment`, add it after the last replay of that game |
| `remove_match_game`          | `tournamentId`, `matchId`, `gameNumber`                                               | Remove one game and its player rows; later imports report each of its replays as `excluded_by_staff`                                        |
| `remove_game_replay`         | `tournamentId`, `matchId`, `gameNumber`, `replay`                                     | Remove one replay of a game split over several; refuses the game's only replay                                                              |
| `queue_replay_analysis`      | `eventId`, `reanalyse?`                                                               | Queue the event's stored replays for the replay worker (new and failed ones; analysed ones too with `reanalyse`); returns the progress      |
| `get_replay_analysis`        | `eventId`                                                                             | The event's replay analysis progress: counts per status, stored files and bytes, the latest failures                                        |

`get_game_stats_import` keeps a large group readable: replays that fit no match of the event (`unknown_teams`, `outside_match_window`) are only counted in `outsideEvent`, and `toReview` lists the other unmatched and failed replays with their `matchId`, `blueParticipantId` and reason. Pass `includeOutsideEvent: true` to list them in `outsideEventReplays`. A typical run: `set_game_stats_group` once per event (the API then imports each match when it is decided), poll `get_game_stats_import` until `completed` or `failed`, fix a misplaced or refused replay with `remove_match_game` and `attach_replay_to_game`, then link renamed players with `list_unlinked_game_players` and `link_game_player`. `attach_replay_to_game` skips the import's team, date and series rules but refuses a match outside the tournament, a blue team outside the match, a game number out of range or already used, a replay already attached (the error says where) and a replay Ballchasing has not processed. A game cut by a crash and restarted has one replay per segment: the import groups replays titled `G<x>.<y>` on its own, and staff add a missed segment with `attach_replay_to_game` and `addSegment: true`, which checks the same refusals except the game number, needs the game to have stats and skips the score check. `remove_game_replay` takes one segment out and excludes its replay.

Roster tools (staff permission and a public `sourceUrl` required). They only queue a proposal: nothing changes until a staff member with the same permission approves it in admin → **Roster proposals** (`/proposals`). A failed approval leaves the proposal pending. Nothing is physically deleted: roster moves close the open contract and record the join and departure sources, teams are marked inactive instead of removed, and merged duplicates stay as redirects.

| Tool                        | Permission                                                  | Description once approved                                                                                                                                                   |
| --------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `add_player_to_team`        | `players.manage`                                            | Close the player's open contracts and open one with the new team and contract role                                                                                          |
| `remove_player_from_team`   | `players.manage`                                            | Close the contract, or detach a current team without one, and set the player `free_agent` or `retired`                                                                      |
| `create_player`             | `players.manage`                                            | Create a player (name, country, status), optionally joining a team with a contract role                                                                                     |
| `update_player`             | `players.manage`                                            | Update name, country, status (`active`, `free_agent`, `retired`) or URL slug. A slug is lowercase letters, digits and single hyphens and must be unique                     |
| `create_team`               | `teams.manage`                                              | Create a team (name, country, logo)                                                                                                                                         |
| `update_team`               | `teams.manage`                                              | Update name, country or logo, or mark an empty team inactive                                                                                                                |
| `upload_team_logo`          | `teams.manage`                                              | Set the team's `light` or `dark` logo variant from an official asset stored on sarpbc.org                                                                                   |
| `add_team_alias`            | `teams.manage`                                              | Record a dated former name (rebrand or sponsor name) of a team                                                                                                              |
| `update_team_alias`         | `teams.manage`                                              | Replace every field of a team's former name                                                                                                                                 |
| `create_contract`           | `players.manage`                                            | Record a dated contract in a player's career, such as a past stint                                                                                                          |
| `update_contract`           | `players.manage`                                            | Correct a contract's team, dates or role, or reopen it                                                                                                                      |
| `merge`                     | `players.manage` for players, `teams.manage` for teams      | Move a duplicate player's contracts, photos, awards and tournament rosters, or a duplicate team's contracts, current players and tournament participations, to the kept one |
| `propose_delete`            | `tournaments.manage` for a match, `teams.manage` for a team | Delete a duplicate match, or an empty team created by mistake or merge it into the team it duplicates                                                                       |
| `propose_tournament_prizes` | `tournaments.manage`                                        | Replace a tournament stage's prize distribution (placement, amount, ISO 4217 currency, team, optional players)                                                              |
| `set_streams`               | `tournaments.manage`                                        | Replace the live streams of an event, a stage or a match (`target`); a list is inherited by the stages and matches below without their own                                  |
| `set_match_lineups`         | `tournaments.manage`                                        | Replace the lineups of one match: the players who actually played each side, stand-ins included                                                                             |
| `set_tournament_roster`     | `tournaments.manage`                                        | Replace one team participant's stage roster, PandaScore included; later syncs keep it                                                                                       |
| `list_roster_proposals`     | `players.manage`, `teams.manage` or `tournaments.manage`    | Not queued: lists proposals by status                                                                                                                                       |

Contract roles are `active`, `benched` and `loaned` for players, and `coach`, `assistant_coach`, `analyst` and `manager` for staff. `add_player_to_team`, `create_contract` and `update_contract` take the role; `create_player` takes it with `teamId` and `effectiveDate` to create a player or staff member and open their contract in one proposal; `list_contracts` returns it. A player who changes role on the same team, for example from `active` to `benched` or from player to coach, gets a new contract with `add_player_to_team` on that team, so their past contracts keep their role. Proposing the team and role the player already holds is rejected. The role shown on player and team pages comes from the current contract.

`upload_team_logo` takes `teamId`, `variant` (`light` or `dark`), the official asset's https `imageUrl` and `sourceUrl`; neither may be Liquipedia. The server downloads the asset from public addresses only (10 s, 2 MB, at most 3 redirects, none of them to Liquipedia), accepts PNG, WebP or SVG without scripts, event handlers or external references, requires 128x128 pixels for raster files, and stages a 512x512 transparent WebP in R2 under `pending/teams/{teamId}/logo-{variant}-{hash}.webp` when the proposal is created. Approval moves it to `teams/{teamId}/logo-{variant}-{hash}.webp`; rejection deletes it. The review shows the variant on light and dark backgrounds. `get_team` and `search_teams` return `logoLightUrl` and `logoDarkUrl`.

A rebrand or a sponsor name is a dated alias of the same team, never a merge or a new team. `add_team_alias` and `update_team_alias` take `teamId`, the `name`, `from` (first day of use), an optional `to` (the day the name stopped being used, omitted while it is still in use), an optional https `logoUrl` of the official logo, an optional `pandascoreId` of a separate PandaScore team record that carried the name, and a required `sourceUrl` from the team, one of its players, the organiser, BLAST, RLEsports or PandaScore; Liquipedia and its mirrors are refused. Periods of one team must not overlap, and the PandaScore id must not belong to another team. On approval the proposal `sourceUrl` becomes the alias source. Past stages show the name in force when they began and matches the name in force on their date; search, `search_teams`, the replay import and PandaScore imports of the aliased PandaScore id use it. `get_team` and `search_teams` return `formerNames`.

PandaScore is a provider, not a guarantor of the data. Staff correct a wrong PandaScore value with the entity's own update path: `update_match`, `update_tournament`, `update_event`, `update_league`, `update_player` or `update_team`. A correction needs a `sourceUrl` (the official rules, an organiser announcement or a VOD), or a source already recorded on the entity, and becomes the entity source. The entity remembers each corrected field, and later syncs keep the staff value instead of PandaScore's; other fields keep following the sync. An event, a stage's slug, format, participants and bracket links stay with the sync; a stage roster is corrected with `set_tournament_roster`. An unchanged value sent with a correction does not count as one, and `endAt: null` hands a stage end date back to the sync.

Every value carries a public source. `set_source` corrects only the source of a match, a stage, an event, a league, a team, a player or a stage award, without touching its values; the sync never overwrites a source. Other sources are corrected with the tool that owns them: a prize row with `update_tournament_prize` and an empty patch, a stage roster with `set_tournament_roster`, a contract with `update_contract` (the unchanged `startDate` re-sources the arrival, the unchanged `endDate` the departure) and a former name with `update_team_alias`. An approved `create_player`, `update_player`, `create_team` or `update_team` records its `sourceUrl` as the profile source, and an approved `propose_player_award` records it as the award source and replaces the stage's award of the same type, which is how a wrong award is corrected. `get_player`, `get_team`, `list_leagues`, `list_events`, `get_event` and `get_tournament_awards` return these sources.

A pending `create_team` or `create_player` proposal returns an `entityRef` (`proposal:<id>`) that stands for the team or player it will create. Later proposals accept it in place of that id: `create_player` `teamId`, `add_player_to_team`, `create_contract`, `add_team_alias` `teamId`, and the `playerIds` of `set_tournament_roster` and `set_match_lineups`. So a new team, its players and their contracts can be proposed together, in one `batch`, before anything is approved. A reference must name a pending or applied creation of the right kind. Its checks run on approval, once the entity exists; approving the dependent proposal first is refused with the name of the proposal to approve before it, and the admin's bulk approval goes oldest first, so selecting all applies the chain in order. Rejecting a creation also rejects every pending proposal that references it, directly or through another one. The review page names a reference after the entity to create. Direct writes such as `create_match` or `update_tournament` need the real id: run them after approval.

`list_roster_proposals` (`players.manage`, `teams.manage` or `tournaments.manage`) lists proposals by `status` (`pending` by default, `applied` or `rejected`) with the names they reference. Check it together with `search_players` / `search_teams` before proposing, so a pending creation is not proposed twice; an applied creation carries the new `entityId`.

A merged duplicate keeps its row and slug; its public page redirects to the kept entity and listings skip it. Merges are refused when two players are distinct PandaScore records or play for different current teams, or when two teams played each other. Two distinct PandaScore teams merge only when the duplicate's name is already a dated former name of the kept team: that former name takes the duplicate's PandaScore id, so the sync keeps routing it to the kept team. If both teams still hold a prize on the same stage, the kept team's prize stays and gains the duplicate's players.

## Data sources and start.gg

Players, teams, tournaments and matches record a `source`: `pandascore`, `manual` or `startgg`. start.gg allows displaying its data with credit. start.gg players and teams are public: `search_*` and `get_*` return them with `source: "startgg"`, including as participants of PandaScore or manual matches. start.gg tournaments and matches are not redistributed: MCP reads exclude them in the query and open-data exports must filter them the same way. A roster proposal whose `sourceUrl` is on `start.gg` creates `startgg` players and teams; `create_tournament` takes `source: "startgg"` explicitly, and matches added to a start.gg tournament inherit it. The public player, team and tournament responses expose `source` so the site can credit start.gg.

Match lineups record, per match and participant, the players who actually played the series, in order. A player is a stand-in when they are not on that participant's tournament roster; the flag is computed on read, so a roster correction updates it. `set_match_lineups` takes `matchId`, one `{ participantId, playerIds }` entry per side and `sourceUrl`, replaces every lineup of the match once approved, and refuses start.gg matches, start.gg sources, unknown or merged players and a player listed twice. `get_match_lineups` answers not found for a start.gg match; the site shows start.gg lineups with a start.gg credit.

Prize distributions record, per tournament stage, a placement, a whole amount in the currency the source states, a team and optionally the players who share it. Each team must be a participant of the stage and each player must be on that team's stage roster, whether the distribution comes from the admin editor or an approved proposal. `propose_tournament_prizes` refuses start.gg tournaments. Amounts are never converted: totals are given per currency, and a prize that lists players is split equally between them on player earnings, rounded to the minor unit of its currency (no cents for JPY or KRW). The overall prize pool stays the one synced from PandaScore (`prizepool`). Prize distributions of start.gg tournaments appear on the site with a start.gg credit, but `get_tournament_prizes`, `get_team_earnings` and `get_player_earnings` do not return them: the earnings tools exclude them in the query and `get_tournament_prizes` answers not found after reading the distribution, like start.gg tournaments and matches.

Live streams are lists of `url`, `platform` (`twitch`, `youtube`, `kick` or `other`, derived from the https URL), `channel` (taken from twitch.tv, kick.com and youtube.com/@handle URLs when omitted), ISO 639-1 `language`, `kind` (`official` or `costream`) and `source`. An event, a tournament stage and a match each hold an optional list. A stage without its own list shows its event's list. A match without its own list shows the PandaScore feed of the match, else its stage's list; a match list replaces the inherited list entirely and never merges with it. An empty list clears an entity's own list. `set_streams` replaces the whole list once approved, require `sourceUrl`, accept PandaScore entities and refuse start.gg tournaments and matches. A start.gg `sourceUrl` marks the streams `startgg`: the site shows them with a start.gg credit, and `get_event`, `get_tournament` and `get_matches` leave them out of `streams`. A staff edit in the admin app keeps the start.gg mark of a stream whose URL it carries over, and marks every stream of a start.gg tournament or match `startgg`. `list_roster_proposals` returns an empty `streams` list for a stream proposal with a start.gg `sourceUrl`. Live streams are separate from the per-game VODs of `set_match_game_vods`.

`get_tournament` and `get_matches` return each match's `winner`, `status` and `pandascoreId` (null for manual matches).

`get_tournament` includes `participants` for manual and PandaScore tournaments. Each entry is the tournament participant `id` plus the team `id`, `slug` and `name`. A start.gg team registered in one of those tournaments is included. start.gg tournaments themselves stay hidden, and their participants are not returned by `create_tournament`, `update_tournament` or `create_match`.

`create_match` still accepts `participantIds`. It also accepts `teams`, a list of team UUIDs or slugs, and resolves each one to the participant registered in that tournament. Calls that pass only `participantIds` are unchanged. A team that does not exist, or that is not registered in the tournament, is rejected with an error that names the team. A match has two sides, filled in order: `participantIds` first (`null` keeps a side empty, for example `[null, id]`), then `teams` and `players`. Zero, one or two sides may hold a participant, so a bracket can be drawn before its teams are known; a third side is refused. `results`, `set_match_winner` and `update_match` still key scores and winners by tournament participant id. Those ids come from `get_tournament` or from the `participants` field on the `create_match` response.

A manual stage shows as a bracket tree once `hasBracket` is set (`create_tournament` or `update_tournament`) and its matches carry `previousMatches`, each `{ previousMatchId, type: winner | loser, slot: 0 | 1 }`, on `create_match` or `update_match`. `slot` is the side the link feeds (0 the first side, 1 the second); without it, the link takes the first side that has neither a participant nor another link, so `teams: [falcons]` with the winner of a first-round match gives Falcons the first side and the feeder the second. Each side is a participant, a link, both once the feeding match is played, or empty; a side left empty stays empty, so `[null, id]` reads back as `[null, id]`. Naming the same participant twice, across `participantIds`, `teams` and `players`, is refused. A previous match must belong to the same stage, a match has at most one feeder per side, links never form a cycle, and the winner of a match feeds one match only, as does its loser: a double elimination upper match sends its winner to one match and its loser to another.

A match without two participants stays `not_started`: its status, scores, winner, forfeit and lineups wait until both sides are known, PandaScore corrections included. A match added to a PandaScore stage needs both participants, since its sides cannot be filled later. Once a feeding match is played, `update_match` `participantIds` puts its winner or loser on the side the link feeds, for example `[null, id]` when only the second side is decided; the link stays. Nothing is filled automatically. `numberOfGames` may be omitted or `null` on `create_match` when the best-of is unknown, and each match keeps its own. A stage that already has matches is completed by creating the next rounds with `previousMatches` pointing at the existing ones; nothing is regenerated. `hasBracket` cannot be turned off while links remain. PandaScore stages and matches refuse these fields so the sync stays the only writer of their bracket. `create_empty_bracket` creates the matches of an empty tree, not started and without teams, on a bracket stage that has no match yet; `update_match` `participantIds` fills them later. `get_tournament` returns each match's `previousMatches` with their `slot`, and `sides`, the participant id on each side or `null`.

VOD links are stored per game on the match. Only https `twitch.tv`, `youtube.com` and `youtu.be` URLs are accepted, optionally timestamped with `t=` (`123` or `1h2m3s`); the source is derived from the host and duplicate URLs within a game are dropped. MCP reads do not return VODs, and VODs of start.gg matches only appear where the match itself does.

Staff playbook for roster-change news drafts (web verification + `create_news_draft`): [playbooks/roster-change-news.md](playbooks/roster-change-news.md).
