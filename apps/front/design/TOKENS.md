# Geist → sarpbc.org Token Mapping

Maps [Geist](https://vercel.com/design) tokens to **`@sarpbc/design`** (`--sb-*` tokens) + **Tailwind v4** as used in `apps/front`.

## Colors

Component tokens are `--sb-*` custom properties in `packages/design/src/styles/tokens.css`, including the `ink` neutral palette (OKLCH, hue 256, chroma 0.004). The semantic layer the page utilities use (`--ui-*` variables, `text-muted`, `bg-default`, …) lives in `packages/ui/src/runtime/theme.css`, which each app's `main.css` imports with `@import "@sarpbc/ui/theme.css"`. It maps `primary` to blue (Geist blue-700 `#006bff` ≈ Tailwind blue-600/700) and `neutral` to `ink`, and the apps' `--color-ink-*` read the design tokens.

### Text hierarchy

| Geist token | Tailwind class                    | Usage                  |
| ----------- | --------------------------------- | ---------------------- |
| gray-1000   | `text-highlighted`, `font-medium` | Primary text, headings |
| gray-900    | default foreground                | Body primary           |
| gray-700    | `text-muted`                      | Secondary, metadata    |
| gray-600    | `text-dimmed`                     | Disabled, placeholders |

### Surfaces

| Geist token    | Class            | Usage                                   |
| -------------- | ---------------- | --------------------------------------- |
| background-100 | `bg-default`     | Page, cards                             |
| background-200 | `bg-elevated`    | Subtle separation only—not general fill |
| gray-alpha-400 | `border-default` | Card borders (`HubCard`)                |

### Accents (state only)

| Meaning                | Geist     | sarpbc.org                                          |
| ---------------------- | --------- | --------------------------------------------------- |
| Primary / link / focus | blue-700  | `variant="primary"` on `SButton`, `text-primary`    |
| Error / destructive    | red-800   | `danger` on `SButton`, `color="danger"` on `SBadge` |
| Warning                | amber-700 | `color="warning"` on `SBadge`                       |
| Success                | green-700 | `color="success"` on `SBadge`                       |

Don't use accent color for decoration. One primary action per view.

## Typography

Geist Sans ≈ system sans. Geist Mono ≈ `font-mono`.

| Geist token   | Tailwind approximation                |
| ------------- | ------------------------------------- |
| heading-32    | `text-3xl font-medium tracking-tight` |
| heading-24    | `text-2xl font-medium tracking-tight` |
| heading-20    | `text-xl font-medium`                 |
| heading-16    | `text-base font-medium`               |
| label-14      | `text-sm`                             |
| copy-16       | `text-base leading-6`                 |
| copy-14       | `text-sm leading-5`                   |
| label-14-mono | `text-sm font-mono tabular-nums`      |

## Spacing

Geist 4px base = Tailwind default scale.

| Geist     | Tailwind |
| --------- | -------- |
| 1 (4px)   | `1`      |
| 2 (8px)   | `2`      |
| 3 (12px)  | `3`      |
| 4 (16px)  | `4`      |
| 6 (24px)  | `6`      |
| 8 (32px)  | `8`      |
| 10 (40px) | `10`     |

Rhythm: `gap-2` in groups, `gap-4`/`mt-4` between groups, `gap-8`/`py-8` between sections.

## Grid module (hub rows)

Named row heights in `apps/front/app/assets/css/main.css` (`@theme` spacing). Human doc: [`apps/front/DESIGN.md`](../DESIGN.md).

| Token        | Variable                                    | px    | Utilities                          | Use                                                         |
| ------------ | ------------------------------------------- | ----- | ---------------------------------- | ----------------------------------------------------------- |
| row          | `--spacing-row` (`3.25rem`)                 | 52    | `h-row`, `min-h-row`               | News link, match row, toolbar                               |
| row-compact  | `--spacing-row-compact` (`calc(row × 2/3)`) | ~29.3 | `h-row-compact`                    | Forum rail, game promo — 3 compact = 2 news rows            |
| row-header   | `--spacing-row-header` (`3.5rem`)           | 56    | `h-row-header`, `min-h-row-header` | Page title band                                             |
| row-dense    | `--spacing-row-dense` (`2.5rem`)            | 40    | `h-row-dense`                      | `HubPanel` band, rows inside a panel                        |
| row-double   | `--spacing-row-double` (`calc(row × 2)`)    | 104   | `h-row-double`                     | Rare 2× cells                                               |
| row-triple   | `--spacing-row-triple` (`calc(row × 3)`)    | ~132  | `h-row-triple`                     | Match hero cards                                            |
| row-stack    | `--spacing-row-stack` (`calc(row × 6)`)     | 264   | `min-h-row-stack`                  | Directory empty/error body                                  |
| card-s       | `--spacing-card-s` (`calc(row × 4)`)        | 176   | `min-h-card-s`                     | Small padded card                                           |
| card-m       | `--spacing-card-m` (`calc(row × 6)`)        | 264   | `min-h-card-m`                     | Medium padded card                                          |
| card-l       | `--spacing-card-l` (`calc(row × 8)`)        | 352   | `min-h-card-l`                     | Large padded card / forms                                   |
| rail-caption | `--spacing-rail-caption` (`4.5rem`)         | 72    | `h-rail-caption`                   | Lead rail only (first in column); section rails use `h-row` |

**Rule:** use these primitives — not `h-11.25`, `h-11.5`, `h-8.25`, or `py-[2.75px]`. Padded cards: `HubCard size="s"` \| `"m"` \| `"l"` (even row multiples + `h-row-snap`; the `frame` outline adds no height). List stacks omit `size`.

## Radius

| Geist | Value  | sarpbc.org                                                          |
| ----- | ------ | ------------------------------------------------------------------- |
| sm    | 6px    | `--ui-radius: 0rem` (sharp)—**project uses zero radius; don't mix** |
| md    | 12px   | `@sarpbc/design` modal/menu default                                 |
| full  | 9999px | `rounded-full` avatars, pills                                       |

## Elevation (light theme)

Prefer borders first. When needed:

```css
/* Raised card */
shadow-sm /* or custom: 0 2px 2px rgba(0,0,0,0.04) */

/* Popover — use the `SPopover` defaults */
```

## Focus ring

Geist: `0 0 0 2px surface, 0 0 0 4px #006bff`. `@sarpbc/design` components include focus styles—don't override unless matching design audit.

## Breakpoints

Geist: sm 401, md 601, lg 961, xl 1200, 2xl 1400.

Tailwind v4 defaults differ—use `sm:`, `md:`, `lg:` consistently with existing pages; verify mobile + laptop + wide.

## Dark theme

Geist dark tokens live at [vercel.com/design.dark](https://vercel.com/design.dark). When adding dark mode to sarpbc.org, map the same semantic names (`bg-default`, `text-muted`) via `@nuxtjs/color-mode` (the `.dark` class on `<html>`)—don't fork per-component colors.
