# sarpbc.org front — Design

Design reference for **`apps/front`** (public site), shared by contributors and agents. This file defines the public site's decisions; [supporting interface conventions](design/INTERFACE.md) provide detailed examples.

Inspired by [Geist](https://vercel.com/design), Linear, and Polar-style product docs: decisions written down, not tribal knowledge.

---

## Principles

1. **Useful first** — every surface makes the next action obvious (follow a match, read news, play Air Riddle).
2. **Space, not lines** — lists are rows separated by spacing, with no rules and no outer frame. Each treatment has one job: a rounded `bg-elevated` fill marks the hovered row or tile, a `border-default` edge marks a control (search, inputs) and the top of the footer. No shadows.
3. **One composition** — hub pages read as a dense, aligned grid; marketing pages read as editorial. Don't mix modes on the same route.
4. **Tokens over magic** — named row heights and semantic colors. Never invent one-off heights like `h-11.25` or `py-[2.75px]`.
5. **Translated by default** — all user-facing copy in every `i18n/locales/*.json` (`en-US`, `fr-FR`, `pt-BR`, `es-ES`, `de-DE`).
6. **Accessible defaults** — keyboard, visible focus, redundant status (not color alone), stable loading skeletons. Links, buttons, and clickable inputs use `cursor: pointer`; text fields use `cursor: text`. Do not set `cursor: default` on them. Global shortcuts ignore key presses in text fields and with a modifier: `/` focuses the header search, and `useGoToShortcuts` navigates with `S` then `N` (news), `M` (matches), `R` (results), `T` (tournaments) or `G` (games) within a second.

---

## Surfaces

sarpbc.org has two public design modes. Same tokens and components; different density and layout.

| Mode          | Routes                                                                               | Layout                                         | Density                    | Job                                          |
| ------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------- | -------------------------- | -------------------------------------------- |
| **Hub**       | `/`, `/matches`, `/news`, `/forum`, `/player`, `/team`, `/tournaments`, `/game/*`, … | Default 3-column shell (`layouts/default.vue`) | Dense, border-aligned rows | Daily returning fans — news, schedule, rails |
| **Marketing** | `/about`                                                                             | `layouts/marketing.vue` — **no** hub sidebars  | Editorial, more whitespace | First-time visitors — what sarpbc.org is     |

### Hub (default)

- Shell: `NavHeader` → 12-col grid (match rail | main | forum/game rail) → `NavFooter`.
- Columns share a **row rhythm** via fixed-height primitives (see [Grid module](#grid-module)). Align with tokens + column wrappers — not ad-hoc `mt-*` / `pt-*` tuning between rails.
- RL Career (`/game/career`) is a standalone game in `layouts/career.vue`: a slim header (logo back to the site, game name, language), no hub rails or footer. Its title screen centers the game name, the actions and a feature grid; play uses its own world rankings as side columns.
- The stats leaderboard (`/stats/players`) uses `layouts/wide.vue`: no match rail, so the filters and the table take nine columns; the forum/game rail stays (`HubSideRail`, shared with the default layout). A player's stats page (`/stats/players/{slug}`) keeps the default layout, like the rest of their profile.
- Homepage (`/`) stays a **news hub**. No marketing hero or pick'em promo as the primary story (product decision 2026-07-30).

### Marketing (`/about`)

- Layout: `layouts/marketing.vue` — `NavHeader`, full-width main (`max-w-7xl`), `NavFooter`; no match lateral bar, no forum preview rail.
- Copy: `content/about/{en|fr}.md` (Nuxt Content) — editorial markdown only.
- Same color, type, and radius tokens; looser vertical spacing; prose-forward.
- Lower density than hub — no `HubCrossCard` row-compact lists or hub grid module on marketing routes.
- Link from footer (and similar entry points) — not from the homepage feed.

**Rule:** if removing the nav still looks like a generic SaaS landing page, branding is too weak for marketing. If a hub page feels sparse or card-heavy, density is wrong for hub.

---

## Color & theme

The theme lives in `packages/ui/src/runtime/theme.css` (the `--ui-*` variables and the semantic utilities below), imported by `app/assets/css/main.css`:

| Intent  | Value                                                          |
| ------- | -------------------------------------------------------------- |
| Primary | `blue`                                                         |
| Neutral | `ink` (the `--color-ink-*` scale, read from the design tokens) |

`ink` comes from `@sarpbc/design` (`packages/design/src/styles/tokens.css`), the source of truth the apps read through `--sb-ink-*`. It is defined in OKLCH with one hue (256) and a chroma of 0.004: only lightness changes between steps, so every grey reads as the same cool charcoal. Dark surfaces climb in even 4-point steps: page `950` (L 10%), image fallbacks `900` (14%), hover `850` (18%), borders `800` (22%), accented `700` (26%). Text steps keep their contrast: `200` (91%), `300` (82%), `400` (68%), `500` (50%). Add or change a step in the design tokens by picking its lightness, never a hex.

In dark mode `--ui-bg` is `ink-950`, `--ui-bg-muted` is `ink-900`, `--ui-bg-elevated` is `ink-850` and `--ui-border` is `ink-800`, so hover and borders are two different greys.

Use semantic classes — not raw hex:

| Intent            | Class                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------- |
| Page surface      | `bg-default`                                                                             |
| Hover / selection | `bg-elevated`                                                                            |
| Image fallbacks   | `bg-muted`                                                                               |
| List separators   | `border-separator` / `row-separator` (`--ui-separator`, transparent in the public theme) |
| Control edges     | `border-default`                                                                         |
| Primary action    | `variant="primary"` on `SButton`                                                         |
| Destructive       | `danger` on `SButton`                                                                    |

### Text hierarchy (black → white)

Ink strength on light surfaces. Never put caption chrome and list titles on the same step.

| Step (darkest → lightest) | Class              | Approx. role                  | Use                                                 |
| ------------------------- | ------------------ | ----------------------------- | --------------------------------------------------- |
| 1 · Near black            | `text-highlighted` | Emphasis / selected           | Active states, strong headings when needed          |
| 2 · Primary ink           | `text-default`     | Body                          | Default copy                                        |
| 3 · Mid gray              | `text-toned`       | Soft chrome                   | Unresolved or tied results                          |
| 4 · Light gray            | `text-muted`       | Nav / meta / dense rail links | Header links, forum rail titles, counts, timestamps |
| 5 · Faintest              | `text-dimmed`      | Disabled / placeholders       | Inactive controls, TBD                              |

**One hierarchy for every list:** caption = `text-sm font-medium text-highlighted`; row label = `text-default` at normal weight; row meta (times, dates, counts) = `text-muted`. On hover a row takes `bg-elevated` and its label turns `text-highlighted` (`group-hover:text-highlighted`, `HubListItem` with `to` is the `group`); meta never changes.

Color signals **state** (live, error, success) — not decoration. One primary action per view.

**Hues by role.** Red, orange, amber, green, teal, blue, violet and pink each come with four roles: `bg-{hue}-solid` for a fill, `text-{hue}-contrast` for text on that fill, `text-{hue}-text` for colored text on the page, and `bg-{hue}-bg` / `border-{hue}-border` for a tinted surface. The hues are Tailwind's; light mode uses darker, chroma-capped fills so they do not glare on white, and tints are the fill mixed into the page background (7 % / 28 % light, 14 % / 40 % dark). `success`, `warning` and `error` read green, amber and red. Pick a role, never a numbered step.

**Results are not states.** Scores, winners and losers stay neutral: the winner's name and score use `font-medium text-highlighted`, the loser's use `text-muted` at normal weight (unresolved or tied: `text-toned`). This applies to result rows, live scores, brackets and the match hero. Never color a score green or red, and never tint a winner's row. Recent-form W/L badges keep `success` / `danger` because each badge is a status label with text, not a score.

**Spoiler-free mode.** The eye toggle in the header stores a `spoilerFree` cookie, so the server renders the same concealed page the visitor sees and logged-out visitors keep the setting. While it is on, every result surface reads `useSpoilerFree()`: scores become `SpoilerHidden`, winners and losers lose their weight difference, and champions, prize placements, winner badges, head-to-head and recent form are hidden, as are scores in match SEO descriptions, the match heading and tournament structured data. `SpoilerRevealButton` reveals one match (match hero, head-to-head, recent form) or one tournament (tournament hero, which also reveals its bracket, match list and prizes). Rows that are links show the hidden placeholder only, because a button cannot sit inside a link. Reveals last until the next full page load, and turning the mode off or on resets them.

**Staff mode.** A staff member turns it on from their profile; it stores a `staffMode` cookie for that browser. Staff actions on public pages (correcting a manual match's status and score, adding a replay) render only when `useStaffMode().can(permission)` is true, so other visitors and staff with the mode off never see them. It is a display preference: the API checks the permission on every write.

Radius comes from the public theme of `@sarpbc/design` (`@sarpbc/design/public.css`, imported by `app/assets/css/main.css`): fields and other controls `rounded-control` (8px), buttons, tabs, pagination and badges fully rounded (`--sb-radius-pill`), hovered rows and tiles `rounded-surface` (10px), menus and popovers `rounded-overlay` (12px), modals `--sb-radius-dialog` (20px). Design components read the same tokens. The staff app does not load this theme and stays sharp. Never write a literal radius.

Controls carry no outline in the public theme (`--sb-outline-width: 0`): fields, secondary buttons, badges and accordions are told apart by their fill (`--sb-control-bg`, a `bg-elevated` grey; secondary buttons darken to `bg-accented` on hover). Closed surfaces (`HubPanel`, notification lists) are a `bg-muted` fill, not an outline. All interactive elements use primary for keyboard focus, which takes precedence over hover. The global rules in `app/assets/css/main.css` cover native controls, links and `@sarpbc/design` components without changing their dimensions. Buttons and inline text links only receive the focus outline. Do not add thicker local focus rings. Forced-colors mode retains its system outline.

Text links in rendered Markdown (news, legal, about) tell destinations apart. Links to sarpbc.org pages, and player or team mentions (`SLink variant="accent"`), use `--sb-primary` with no underline until hover. Links leaving sarpbc.org use `text-highlighted` with a dashed `text-dimmed` underline that takes the text color on hover. Article cards connect directly to the discussion composer with a single shared border.

---

## Typography

Text uses Geist (`font-sans`). Headings `h1`–`h3` use Funnel Display (`font-display`, set in `main.css`), so give every title a real heading element rather than a styled `div`. Mono for IDs, codes, and aligned stats (`font-mono`, `tabular-nums`).

| Role                  | Classes                                                                 |
| --------------------- | ----------------------------------------------------------------------- |
| Page title (hub band) | `text-xl font-medium` inside `h-row-header`                             |
| Section / rail label  | `text-sm font-medium text-highlighted`                                  |
| List row label        | `text-default` (`text-row` in the main column, `text-xs` in rails)      |
| List meta             | `text-xs text-muted`; clock times, scores and counts add `tabular-nums` |
| Result winner         | `font-medium text-highlighted` (loser: `text-muted`)                    |
| Article title         | `text-3xl md:text-4xl font-medium tracking-tight`                       |
| Article body          | `text-lg` (18px)                                                        |
| Article H2 / H3       | `text-2xl` / `text-xl`, `font-medium text-highlighted`                  |
| Match hero            | Score `text-4xl tabular-nums`; team names `text-base`; meta `text-sm`   |
| Marketing H1          | Larger (`text-2xl`–`text-3xl`), `tracking-tight`, more lead-in space    |

**Two weights:** `font-normal` (400) and `font-medium` (500). Medium is the only emphasis weight — titles, headings, captions, links, `strong`, winners — and matches the 13px controls of `@sarpbc/design`. Do not use `font-semibold` or `font-bold`; emphasis beyond medium comes from size and the text hierarchy, not weight. UI labels default to `text-sm` (14px).

Headings in news prose are real `##` / `###` headings, larger than the body text. Do not fake a heading with a bold paragraph.

**Sentence case everywhere.** Captions, footer columns and labels are never `uppercase` or widely tracked; hierarchy comes from the text steps above. Error pages show the status code as a quiet `font-mono text-sm text-muted` line above the heading, not as a display number.

**Details set once, globally** (`app/assets/css/main.css`, `@layer base`). Do not repeat them per component:

- `h1`–`h3` balance their lines (`text-wrap: balance`) and paragraphs, list items and captions avoid orphans (`text-wrap: pretty`), so two-line row titles never end on one word.
- Text selection uses the primary at 32 % over the page with `text-highlighted`; text fields use a primary caret.
- Underlines sit `0.2em` below the baseline at the font's own thickness.
- Anchored headings land below the fixed header (`scroll-padding-top`); punctuation hangs at the edge of a line; mobile browsers do not inflate text.

---

## Grid module

Hub lists and rails sit on a **4px base** with a modular **row scale**. Tokens live in `app/assets/css/main.css` (`@theme` → Tailwind spacing). Prefer height utilities: `h-row`, `min-h-row`, `h-row-compact`, …

| Token                  | CSS variable                   | rem                             | px    | Utilities (examples)               | Use                                                                      |
| ---------------------- | ------------------------------ | ------------------------------- | ----- | ---------------------------------- | ------------------------------------------------------------------------ |
| **row**                | `--spacing-row`                | `3.25rem`                       | 52    | `h-row`, `min-h-row`               | Default list row, news link band, match row, toolbar                     |
| **row-compact**        | `--spacing-row-compact`        | `calc(row × 2/3)` (~`1.833rem`) | ~29.3 | `h-row-compact`                    | Dense rail rows — **3 compact = 2 row** (forum vs news)                  |
| **row-header**         | `--spacing-row-header`         | `3.5rem`                        | 56    | `h-row-header`, `min-h-row-header` | Page title band (`HubCrossCard`)                                         |
| **row-dense**          | `--spacing-row-dense`          | `2.5rem`                        | 40    | `h-row-dense`                      | `HubPanel` band and rows of the tables or lists inside a panel           |
| **row-compact-double** | `--spacing-row-compact-double` | `calc(row-compact × 2)`         | ~58.7 | `h-row-compact-double`             | Two compact rail rows as one block (RL Career stat bars)                 |
| **row-double**         | `--spacing-row-double`         | `calc(row × 2)`                 | 104   | `h-row-double`                     | Rare 2× cells                                                            |
| **row-triple**         | `--spacing-row-triple`         | `calc(row × 3)` (~`8.25rem`)    | ~132  | `h-row-triple`                     | Match hero cards (3× default row)                                        |
| **row-stack**          | `--spacing-row-stack`          | `calc(row × 6)` (`16.5rem`)     | 264   | `min-h-row-stack`                  | Directory empty/error body                                               |
| **card-s**             | `--spacing-card-s`             | `calc(row × 4)`                 | 176   | `min-h-card-s`                     | Small padded card (`HubCard size="s"`)                                   |
| **card-m**             | `--spacing-card-m`             | `calc(row × 6)`                 | 264   | `min-h-card-m`                     | Medium padded card (`HubCard size="m"`)                                  |
| **card-l**             | `--spacing-card-l`             | `calc(row × 8)`                 | 352   | `min-h-card-l`                     | Large padded card / forms (`HubCard size="l"`)                           |
| **rail-caption**       | `--spacing-rail-caption`       | `4.5rem`                        | 72    | `h-rail-caption`                   | **Lead** rail only (first in a hub column); = page title 56 + `gap-4` 16 |

Card floors (`card-s` / `card-m` / `card-l`) are **even** multiples of `row`, so they also land on compact rail rows (3 compact = 2 row). `HubCard` draws a separator above its content with the `frame` utility, and nothing below it, painted over the rows so it adds no height and a hovered row never covers it. Each `HubListItem` draws its own top separator (`row-separator`, an inset shadow). `HubCard size` applies the matching `min-h-card-*` and `h-row-snap`, which rounds extra growth to `n × row-double`. List cards stay content-sized: they are exact row stacks.

**Two card languages, one rule.** Collections (matches, players, transfers, events, news) are open lists: `HubRail` caption above a `HubCard`, no side edges. A self-contained object that is read as one block (a comment, one team in a stats table, a settings group) is a `HubPanel`. Never mix both inside one section, and never rebuild a panel by hand.

**States rule:** use these row primitives — not `h-11.25`, `h-11.5`, `h-8.25`, `py-[2.75px]`, or other arbitrary heights.

**Free-height blocks** (hero cards, profile cards, error/empty cards) that sit in the main column get `h-row-grid`: it rounds the used height, borders included, up to a whole number of `row`s so every block below still lands on the sidebar row lines. Error and empty cards use `flex min-h-row-stack h-row-grid items-center` around `SErrorState` / `SEmptyState`.

Padded content keeps its position at the top when the card snaps taller; extra grid space belongs at the bottom. Discussion composers use a `h-row` label band so the textarea starts on the next match-row boundary. Submit actions align right with `px-4`. Button presses change the background only; do not scale them.

Legacy → target:

| Avoid                          | Prefer                                                |
| ------------------------------ | ----------------------------------------------------- |
| `h-11.25`, `h-11.5`            | `h-row`                                               |
| `h-14` (title bands)           | `h-row-header` / `min-h-row-header`                   |
| `md:h-18` (rail labels)        | `h-rail-caption`                                      |
| `py-[2.75px]!` + `leading-5.5` | `h-row-compact` (+ consistent leading)                |
| `max-h-8.25`                   | `h-row-compact` or an explicit compact control height |

Shared list/rail components (`HubListItem`, `HubRail`, `HubColumn`) encode these sizes so pages don't re-declare heights. `HubListItem` maps `size` prop → row utilities (see below).

---

## Components

Prefer `@sarpbc/design` (`SButton`, `SFormField`, `SLink`, `SModal`, `STable`, …), auto-imported with the `S` prefix. Templates never use native `button`, `input`, `select` or `textarea`: `pnpm check:native-controls` rejects them unless a `<!-- native-control: reason -->` comment explains the exception. Generic components (`SEmptyState`, `SErrorState`, …) live in the library; layout bound to the hub row grid lives in `app/components/hub/` (`Hub*`). Extend either when a pattern repeats 3+ times.

| Primitive         | Role                                                                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `HubCard`         | List or body container (`frame`: separator above, open below, no side edges, no fill); `size` `s` \| `m` \| `l` for padded bodies on the row grid                              |
| `HubPanel`        | Closed card for a self-contained object: `bg-muted` fill, optional `h-row-dense` band over `bg-elevated` (`title` or `#title`, `#actions`)                                     |
| `HubCrossCard`    | Hub title band / hero block, with no frame                                                                                                                                     |
| `HubListItem`     | Hub list row — fixed row height (`h-row` / size tokens), optional link; rows have no separators                                                                                |
| `MatchLiveBadge`  | Live status with text + color                                                                                                                                                  |
| `HubRail`         | Rail section: caption band + card body. `caption`: `lead` (72px, first in column) \| `section` (52px, default)                                                                 |
| `HubColumn`       | Hub grid column wrapper (`variant`: `rail` \| `main`)                                                                                                                          |
| `HubPageBody`     | Main-column page shell: `HubRail caption="lead"` + body gap so first content aligns with sidebar lead rails                                                                    |
| `HubPageHeader`   | List-page title band (`HubCrossCard` + `h-row-header`) — use for directory/list hubs, not detail bodies                                                                        |
| `SErrorState`     | Failed load: warning icon, message, neutral outline **Retry** (`common.retry`). Never swallow a fetch error into an empty list                                                 |
| `SEmptyState`     | Nothing to show: icon, title, optional hint, actions in the default slot                                                                                                       |
| `HubPagination`   | Previous / page / next bar on one `h-row`                                                                                                                                      |
| `HubLetterFilter` | Directory A–Z filter on one `h-row`; scrolls horizontally when the column is too narrow                                                                                        |
| `HubTabNav`       | A page's sections as routes, left-aligned on one `h-row` under its header (`STabLinks`); the selected pill slides to the new tab: entity profiles, tournament stages, pick'ems |

#### Actions and interactive states

Use `SButton` directly. Every button picks one rung of this ladder; its props are closed, so there are no other variants.

| Rung        | `SButton` props                                                   | Use                                                                      |
| ----------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Primary     | `variant="primary"`                                               | The one action the view exists for: submit, sign in, start. One per view |
| Secondary   | `variant="secondary"`                                             | Alternatives, cancel, retry, rail and promo calls to action, consent     |
| Tertiary    | `variant="tertiary"`                                              | Inline row actions, icon buttons, toolbars, filters                      |
| Destructive | `danger` on any variant (`primary` to confirm, `tertiary` inline) | Delete, abandon, retire                                                  |

- Primary is brand blue in both themes. Do not use inverted neutral solid buttons as the main action.
- Secondary buttons draw their edge in the same hairline as cards and rows, so a button sitting against a card reads as one surface.
- Buttons are `sm` (24px), `md` (28px, default) or `lg` (36px, full-width choices such as sign-in methods) and share the 13px control text with fields. A single choice among options is an `SRadioGroup`, not a row of buttons; switching views of the same content is `STabs`. One tab style exists: plain labels spaced apart and left-aligned, the current one on `bg-elevated` in `text-highlighted`, with no outline and no separators. The page's own sections are routes (`HubTabNav`); views inside one section, such as a game's stats, sit in the section caption or toolbar.
- Labels inside a clickable row are text (`text-muted`), not badges or buttons. The row hover already signals the target.
- **Hover:** clickable rows, tiles and cards use the `interactive-surface` utility (`bg-elevated` on hover and press, no transition), matching tertiary buttons. Do not add other hover fills.
- **Selected:** toggles set `aria-pressed`, and in-page view switches set `aria-current="page"`. A tertiary `SButton` shows the choice with `selected`: `bg-elevated` and `text-highlighted` (`HubLetterFilter`). Other controls use the `selectable` utility, which adds `bg-elevated`, `text-highlighted` and a 1px inverted inner outline. Keyboard focus keeps priority. Do not mark a selection with primary color or thicker rings.
- **Text links:** `SLink` — `primary` (the default) for navigation, entity names and meta; `secondary`, underlined with dashes, for links inside running text (auth switches, policies, sources); `accent`, in the primary color, for player and team mentions in articles. Both share the muted text color. `SNavigationMenu` items use the same link styles.

#### `HubListItem` sizes

| `size` prop             | Row utilities                        | Token      |
| ----------------------- | ------------------------------------ | ---------- |
| `compact` (dense rails) | `h-row-compact`, `min-h-row-compact` | ⅔ of `row` |
| `default`               | `h-row`, `min-h-row`                 | 52px       |
| `header`                | `h-row-header`, `min-h-row-header`   | 56px       |
| `double`                | `h-row-double`, `min-h-row-double`   | 104px      |

Props: `to` (renders `NuxtLink` with hover/focus and marks the row as the hover `group`). Default slot; override padding via `class` (default `px-2`).

#### `HubCard` sizes

Padded bodies (forms, prose, empty states) — not list stacks.

| `size` prop | Utilities                    | Token   |
| ----------- | ---------------------------- | ------- |
| `s`         | `min-h-card-s`, `h-row-snap` | 4 × row |
| `m`         | `min-h-card-m`, `h-row-snap` | 6 × row |
| `l`         | `min-h-card-l`, `h-row-snap` | 8 × row |

Omit `size` on list cards. Prefer `size="l"` over `min-h-row-triple` on forms.

### Rails & list rows

- **Rails** (match lateral, forum preview, game promo, homepage transfers): wrap each section in `HubRail` — caption `flex-col-reverse pb-2 pl-2` + `text-highlighted`, then an `HubCard` in the default slot. Captions carry no rule: the card's top separator is the only line. `separator` is transparent on the public site, so structural outlines (game tiles and boards, Career panels) use `border-default`. Use `caption="lead"` on the **first** rail in a hub column (72px / `h-rail-caption`, aligns with `HubPageHeader` + `gap-4`), so row stacks start on the same pixel in every column (3 compact forum rows = 1 double news row = 2 match rows). Below `md` there is no sidebar to align with: lead captions shrink to `h-row`, and an empty lead caption (`HubPageBody` without `#caption`) is hidden. Section captions are a plain `h-row` band. The right rail keeps its compact forum rows on purpose; below its first card it does not follow the 52px grid. Rail sections sit `mt-12` apart. The right rail holds, in order, the forum, the games (Air Riddle, RL Career, Pick'ems: icon tile, name and one-line description), the latest transfers (`TransferRow stacked`) and the five most watched live Twitch streamers (`StreamerRail`, hidden when nobody is live, linking to `/streamers`). Transfer rows show the player, then the move as two team logos (`TransferSide`: logo, plus the role when it is not a starter, or "No team"), from → to; a same-day move between teams is one transfer.
- **Hub columns**: `layouts/default.vue` wraps columns in `HubColumn`. The match rail stays `hidden md:flex` on an outer wrapper (avoid `hidden` vs `flex` clash on the column root). Forum rail uses `variant="rail"` (`mt-4 md:mt-0` for mobile stack). Main uses `variant="main"` (no column top padding — pages own title bands). Columns are separated by the grid gap only: no vertical rules. Do not add per-rail `pt-8` or `md:h-18` offsets.
- **Detail page bodies**: wrap main-column detail pages in `HubPageBody` (`HubRail caption="lead"` + `gap-4` body). Keep `#caption` empty when used only for rail alignment (match detail). Put the scoreboard / hero / sections in the default slot; secondary meta (tournament, status, format) belongs under the hero card, not in the caption band. Caption is flush above the first body child (no gap) so card tops line up with sidebar cards. Use `captionAlign="center"` (default) or `start` for left labels when caption content is present.
- **List rows**: `HubListItem` for news (`NewsRow`) and match rows (`MatchRow`, `MatchResultRow`); fixed height from the grid module. Rows have no rules between them; the hover fill marks the target. The results rail stacks each match (`MatchResultRow stacked`): one team per line with its logo, name and score, winner in `text-highlighted`. `MatchRow` puts the schedule between the two teams: live label and score, today's time, the short tomorrow label over the time, or the day and month for any other date (`Intl`, so `8:15 PM` / `Nov 6` in English and `20:15` / `6 nov.` in French). The homepage main column is the news feed grouped by month (`groupNewsFeedByMonth`), with no lead story or cover; below `md` the latest transfers follow the first month. The list mixes articles and shorts by date: all shorts of one ISO week fold into a single `NewsWeekRow` titled `Short: <newest short of the week>`, dated by that short and linking to the week page. Once the week ends its row no longer changes; the first short of a new week opens a new row (`utils/news-feed.ts`). A rail that has a full page makes its white title the link to it (`HubRail` `to`, underlined on hover); there are no separate "see all" links. Posts are created from the button above the `/forum` list or the last row of the forum rail. Signed-out visitors see neither of them, nor the comment composer and Reply buttons; there is no sign-in prompt in their place.
- **Match event groups** (`MatchListGroup`): wrap each tournament in `HubRail caption="section"` + `HubCard`. Upcoming lists and pick’em days group by local day first (`h-row` date caption).
- **Tournament event groups** (`TournamentListGroup`): the API returns events with their stages, newest first. Each event gets an `HubRail caption="section"` carrying the small logo, the event name (linking to the event page), LAN/Online and prize pool; each stage is one `h-row` with name, dates and team count.
- **Tournament event page** (`/tournaments/{event}`): `HubPageBody` with an event hero card (league, event name, status, dates, format, prize pool, stage count, champion once finished), then one section per stage, newest first. Each section's caption links the stage name to its page and shows its dates and status; the stage bracket sits below in an `HubCard`. Stage pages show the event name as a link above their title.
- **Directories** (`/player`, `/team`): `HubLetterFilter` sits directly above the first `HubCard` of `HubListItem` rows (square 28px image, name, team or location meta), with no `gap-4` between them.
- **Stats tables** (`STable` with `fit`): `row-dense` rows with no rules, a quiet 12px `text-muted` header and `text-muted` figures. Only the player or event name (`text-default`) and the sorted column (`font-medium text-highlighted`) stand out. Percentages always show one decimal so the digits align. A team shows its logo before its name (`StatsTeamName`); a compact cell keeps the logo alone when the table is narrow. On the wide stats pages totals and per-game figures sit side by side, and shots only show from 56rem (`wide` columns); a tournament page, half as wide, switches between them. A row that leads somewhere is one link with the row hover. Leaderboards number their rows and keep the header under the site header (`sticky`); when the column is too narrow for every figure they become a ranked list showing one chosen stat. Other fitted tables scroll sideways with the first column pinned.
- **Stats pages** (`/stats/players`, `/stats/players/{slug}`): the player or team is in the path, every filter is in the query. `StatsFilters` is one bar above the table: the period and the venue stay in view, every other filter goes in the Filters menu (`StatsFilterMenu`, a popover, a slideover under 640px) and shows next to it as a removable button once active. Each choice applies at once. Choosing custom dates adds two date fields next to the period. The leaderboard opens on the current year, a player on all time; a leaderboard row passes its period, venue, format and opponent on to the player's page. A URL with filters is `noindex`; a player's page is indexed from 10 games. The Stats tab of a player's profile links to their stats page, which shows the same tabs.
- **Dense data cards** (recent form, head-to-head, results): same `HubCard` + `HubListItem` stack — **not** `p-4` / nested elevated pills. Wrap titled blocks in `HubRail` (default section caption); do not use `section` + `gap-3` + bare `h2`. Reserve padded `HubCard` shells (`size="s"` \| `"m"` \| `"l"`) for prose / forms / centered empty states.
- **Discussion threads**: Each comment is a discrete bordered box (header band / body), not a divider row in a flush card. Each comment is a `HubPanel` whose band holds the avatar, author, date and actions. Nested replies and the reply composer are indented with `pl-6` and stack with `gap-4`, without connector lines. Root comments stack with `gap-4`. Composer is its own `HubCard`. Primary action is Reply; permalink / report / moderation live in a more-actions popover.
- **Don't** put marketing cards in the hub hero/main column.

### Hub page headers

Hub list pages share chrome via `HubPageHeader` (`app/components/hub/PageHeader.vue`):

- Outer shell: `HubCrossCard` + `h-row-header` (56px title band).
- Inner layout: centered `h1` (`text-xl font-medium`) + optional `#meta` slot (`text-sm text-muted`).

Vary **inner content** per hub — not the outer chrome:

| Hub         | Title                          | Meta slot (when data is available) |
| ----------- | ------------------------------ | ---------------------------------- |
| Matches     | `page.matches.title`           | — (live count lives in the list)   |
| Results     | `page.results.title`           | —                                  |
| Tournaments | `page.tournaments.index.title` | Next upcoming event name           |
| Forum       | `page.forum.index.pageTitle`   | Post count                         |
| Pick'ems    | `page.game.pickems.title`      | Open pick'em count                 |
| Players     | Letter or directory title      | Total player count                 |
| Teams       | Letter or directory title      | Total team count                   |
| Transfers   | `page.transfers.title`         | Matching transfer count            |
| Ranking     | `page.ranking.title`           | —                                  |

Copy for meta lines: `page.hub.headers.*` in locale files. Keep meta factual — no marketing fluff or eyebrow micro-labels.

---

## Motion

Use motion (CSS transitions) for **presence and feedback**, not decoration.

| Do                                             | Don't                                      |
| ---------------------------------------------- | ------------------------------------------ |
| Popovers, modals, user-triggered state         | Decorative loops, autoplay attention grabs |
| ~150ms state / ~200ms popover / ~300ms overlay | `transition: all`                          |
| `transform` + `opacity` only                   | Layout-thrashing anims                     |
| Honor `prefers-reduced-motion`                 | Ignore reduced-motion                      |

---

## i18n & copy

- Strings: every `i18n/locales/*.json` via `$t()`.
- Links: `$localePath()`.
- Editorial pages (news, about, contact, legal) exist in `en-US` and `fr-FR` only. They set `definePageMeta({ editorial: true })`: other locales show the English body, canonicalise to the English URL and drop their own `hreflang`. Add a static one to `EDITORIAL_PAGES` in `nuxt.config.ts` to keep it out of the other locales' sitemaps.
- Buttons / titles: Title Case. Body / toasts: sentence case.
- Toasts: specific outcome, no trailing period, never “successfully”.
- Errors: what failed + what to do next.
- In-progress: `Saving…` (ellipsis character).
- Units: non-breaking space in locale files (`10\u00a0MB`).
- Separators: never put a middle dot (`\u00b7`) or bullet between inline items. Separate them with spacing (`gap-3` or wider) or put them on their own lines.

API messages from NestJS often surface in toasts — keep them actionable (see [interface conventions](design/INTERFACE.md#9-nestjs--ui-contract)).

---

## Contributing rules

1. Read this file before changing hub chrome, list density, or `/about`.
2. **Hub vs marketing:** pick one mode per route; don't add hub sidebars to marketing or marketing heroes to `/`.
3. **Tokens only:** `scripts/lint-design-tokens.ts` (wired into `pnpm lint`) rejects classes that bypass this document: weights other than `font-normal` / `font-medium`, `uppercase` and wide tracking, numbered palette colors and `white` / `black`, literal radii, shadows, `transition-all`, the legacy row heights, and arbitrary values other than grid templates and aspect ratios. A justified exception carries its reason: `<!-- design-token: reason -->` before the element, or `// design-token: reason` above the line.
4. **Primitives first:** `@sarpbc/design` (`S*`) → existing `Hub*` (`app/components/hub/`) → a new library component or `Hub*` only when reuse is clear.
5. **i18n:** every user-visible string in every locale.
6. **States:** empty, loading (skeleton matching layout), error, success — before shipping.
7. **Agents:** read the root [AGENTS.md](../../AGENTS.md), this design document and the supporting references relevant to the change. Link the applicable decision in PRs rather than copying the full guide.
8. **Admin** (`apps/admin`) is a separate surface — out of scope for this doc.

### Docs map

| Audience              | Doc                                                                 |
| --------------------- | ------------------------------------------------------------------- |
| Design decisions      | `apps/front/DESIGN.md`                                              |
| Interface conventions | [INTERFACE.md](design/INTERFACE.md)                                 |
| Token cheat sheet     | [TOKENS.md](design/TOKENS.md)                                       |
| Repo / stack index    | root [`AGENTS.md`](../../AGENTS.md), [`README.md`](../../README.md) |

---

_Grid tokens: `app/assets/css/main.css`._
