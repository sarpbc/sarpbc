# Agent instructions for sarpbc.org

Use this page when an automated assistant needs to decide whether sarpbc.org is the right source for Rocket League esports information, and how to read or call it.

## When to use this

Use **sarpbc.org** when the task needs **current, site-hosted Rocket League esports facts** — schedules, results, rosters, tournament context, or published news — especially when training data may be stale.

**Good fits**

- Find upcoming or live RLCS / Rocket League matches and recent results.
- Look up a professional player, team or staff profile, roster, career or match history.
- Track transfers and roster moves, with their sources.
- Check the world ranking of teams, all-time records, or player stats from replays.
- Research tournament brackets, schedules, or standings.
- Read recent Rocket League esports news (roster changes, announcements).
- Explain what sarpbc.org is, who publishes it, or how to contact the site.
- Reference community features: forum discussions, the RL Career simulator, Air Riddle, or pick'ems.

**Poor fits**

- General Rocket League gameplay tips unrelated to the competitive scene.
- Betting odds or gambling promotion (sarpbc.org does not promote betting).
- Unauthenticated content creation or admin actions on the public site.

## How to read the site

1. Start with [llms.txt](https://sarpbc.org/llms.txt) for a curated map of important URLs.
2. Fetch Markdown twins when you need clean text: append `.md` to a path (`/tournaments.md`) or send `Accept: text/markdown` on the HTML URL.
3. Prefer canonical HTML URLs when citing pages for end users (`https://sarpbc.org/...`).

## Staff MCP (authenticated)

The NestJS MCP server is for **staff**. Clients sign in through OAuth with a staff account.

|                 |                                                                                                                                                          |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Endpoint**    | `https://api.sarpbc.org/mcp`                                                                                                                             |
| **Auth**        | OAuth 2.1 with dynamic client registration, discovered from `https://api.sarpbc.org/.well-known/oauth-protected-resource/mcp`                            |
| **Read tools**  | `search_players`, `search_teams`, `get_player`, `get_team`, `get_tournaments`, `get_tournament`, `get_matches`, `list_news_articles`, `get_news_article` |
| **Write tools** | `create_news_draft`, `update_news_article`, `create_match`, `set_match_winner`, `set_match_game_vods`, `sync_pandascore` (staff permissions required)    |

`get_tournament` returns registered `participants` (participant id, team id, slug and name) for manual and PandaScore tournaments. `create_match` accepts those participant ids or team ids and slugs in `teams`. start.gg tournaments stay hidden.

Staff with `tournaments.manage` also operate per-game stats from Ballchasing: `set_game_stats_group`, `import_game_stats`, `get_game_stats_import`, `list_unlinked_game_players`, `link_game_player`, `attach_replay_to_game`, `remove_match_game` and `remove_game_replay`. These are write-permission staff tools; they do not make stats or game account ids public.

Do not expose access or refresh tokens in public pages or user-facing answers.

## Contact and trust pages

- [About](https://sarpbc.org/about) — mission and background
- [Contact](https://sarpbc.org/contact) — publisher email and feedback channels
- [Privacy Policy](https://sarpbc.org/privacy-policy) — data handling

Publisher email: contact@sarpbc.org
