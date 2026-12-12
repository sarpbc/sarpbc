# @sarpbc/design

sarpbc.org's own component library, which replaced Nuxt UI. Tailwind remains in the apps for page layout utilities. Components are plain Vue with scoped CSS and no runtime styling dependency.

## Rules

- Every variant is a decision, not an option. The UI is dense: `sm` sizes are for tables and toolbars, and nothing is larger than `md`.
- Tokens live in `src/styles/tokens.css` as `--sb-*` custom properties named by role, and a theme (`src/styles/public.css`) overrides some of them (`--sb-bg-elevated`, `--sb-text-muted`), never by value. Dark mode follows the `.dark` class the apps' color mode sets on `<html>`.
- Buttons and fields share one text size (`--sb-control-text`, 13px) and fixed heights: `sm` 24px, `md` 28px. Sizes change only the height and side padding, and a field is as tall as a `md` button.
- Props are closed unions from `src/types.ts`. Color is never free: a button is blue or grey because of its role, and red only when `danger`.
- The library renders no icon set and knows no router. Hosts provide both through `DESIGN_ADAPTERS`:

```ts
import { DESIGN_ADAPTERS } from "@sarpbc/design";
import "@sarpbc/design/tokens.css";

app.provide(DESIGN_ADAPTERS, { icon: Icon, link: NuxtLink });
```

## Components

| Component        | API                                                                                                                                                                                                                                                                   |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Accordion`      | `items`: label, content; several can open at once, and closed answers stay in the page for search engines                                                                                                                                                             |
| `ActionList`     | `items`: label, optional `description` and `danger`; each row acts at once (`@select`)                                                                                                                                                                                |
| `Avatar`         | `alt` (initials fallback), `src`, `icon`, `size`: xs, sm, lg                                                                                                                                                                                                          |
| `Badge`          | `color`: neutral, info, success, warning, danger · one look, one size                                                                                                                                                                                                 |
| `Breadcrumb`     | `items`: label and optional `to`; the last is the current page                                                                                                                                                                                                        |
| `Button`         | `variant`: primary, secondary, tertiary · `danger` · `size`: sm, md · icon-only is square                                                                                                                                                                             |
| `Checkbox`       | `v-model` (`indeterminate` too) · `label`, `ariaLabel`, `disabled`                                                                                                                                                                                                    |
| `Combobox`       | `v-model`, `v-model:search-term` · `items`, `multiple`, `remote`, `loading`, `placeholder`                                                                                                                                                                            |
| `CommandPalette` | `groups` of items · `v-model:search-term`, `placeholder`, `empty`, `loading`; a group can be `remote`                                                                                                                                                                 |
| `ContextMenu`    | `items`: groups of actions, as in `DropdownMenu` · default slot is the element that takes the right click                                                                                                                                                             |
| `DropdownMenu`   | `items`: groups of actions (`label`, `icon`, `danger`, `onSelect`) · `align` · default slot is the trigger                                                                                                                                                            |
| `FormField`      | `label`, `required`, `hint`, `description`, `help`, `error`; wires id and aria to inputs                                                                                                                                                                              |
| `HoverCard`      | `v-model:open` · `side`, `align`; a tap toggles it on touch screens                                                                                                                                                                                                   |
| `Input`          | One look · `icon`, `trailingIcon`, `loading`                                                                                                                                                                                                                          |
| `InputNumber`    | `v-model` · `min`, `max`, `step`, `grouping`                                                                                                                                                                                                                          |
| `Kbd`            | `size`: sm, md                                                                                                                                                                                                                                                        |
| `Link`           | `to` · `variant`: primary, secondary                                                                                                                                                                                                                                  |
| `Modal`          | `title` (required), `description`, `dismissible`, `size`: md, lg, xl, 2xl · slots `body`, `footer`, `content`; default slot is the trigger                                                                                                                            |
| `NavigationMenu` | `items` · `orientation`: horizontal, vertical                                                                                                                                                                                                                         |
| `Pagination`     | `v-model:page` · `total`, `itemsPerPage`                                                                                                                                                                                                                              |
| `Popover`        | `v-model:open` · `side`, `align`, `dismissible`                                                                                                                                                                                                                       |
| `Radio`          | `value` · `label`, `description`, `status`: success, danger; inside a `RadioGroup`                                                                                                                                                                                    |
| `RadioGroup`     | `v-model` · `items`, `variant`: list, cards (a description makes a full-width card), text · `orientation`; the way to pick one option among several                                                                                                                   |
| `ScrollArea`     | `orientation`: vertical, horizontal, both · thin overlay scrollbar shown on hover or scroll; it takes no width, so content never shifts · sized by the caller                                                                                                         |
| `Select`         | `v-model` · `items` or `groups`, `placeholder`, `loading`                                                                                                                                                                                                             |
| `Separator`      | `orientation`, `label`                                                                                                                                                                                                                                                |
| `Skeleton`       | Sized by the caller                                                                                                                                                                                                                                                   |
| `Slideover`      | `v-model:open` · `title` (required), `description`, `side`: left, right                                                                                                                                                                                               |
| `Spinner`        | One look                                                                                                                                                                                                                                                              |
| `Switch`         | `v-model` · `label`, `description`                                                                                                                                                                                                                                    |
| `Table`          | TanStack `columns` and `data` · `loading`, `sticky`, `caption`, `@select` · `v-model:sorting` (the page sorts its data) · `v-model:selection` with `rowId`, `canCheck` (row and header checkboxes) · column `meta`: `align`, `rowHeader` · slots `<id>-cell`, `empty` |
| `Tabs`           | `v-model` · `items`, `ariaLabel`                                                                                                                                                                                                                                      |
| `Textarea`       | One look · `autoresize`                                                                                                                                                                                                                                               |
| `Toaster`        | Renders the toasts raised by `useToast()`; `color`: success, info, warning, danger                                                                                                                                                                                    |
| `Tooltip`        | `text` · `side`                                                                                                                                                                                                                                                       |

`apps/catalog` is a playground for every component.

## In the Nuxt apps

`@sarpbc/ui` wires the library into `apps/front` and `apps/admin`: it registers the components as `S*` (`<SButton>`), loads the tokens, provides `<Icon>` and `<NuxtLink>` as adapters, and declares the cascade layer order so the `components` layer stays above Tailwind's preflight and below its utilities.

Front and admin share one base: the font, the `ink` scale, links and focus rules live in `packages/ui/src/runtime/theme.css`, whose `--ui-*` roles read the design tokens.

## Themes

`tokens.css` is the default theme: sharp corners and a separator line between list rows. The staff app uses it as is.

`public.css` is the public site's theme. `apps/front` imports it after the tokens; it rounds controls (`--sb-radius-control`), surfaces (`--sb-radius-surface`) and overlays (`--sb-radius-overlay`) and makes `--sb-separator` transparent, so lists rely on spacing. A theme only overrides tokens; components never branch on the theme.

## References

- [Nuxt UI](https://ui.nuxt.com): the starting point for component APIs and several themes (form field, kbd, separator, skeleton).
- [design.interfere.com](https://design.interfere.com): a visual reference for the library's look.
