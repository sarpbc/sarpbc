export interface Game {
  description: string;
  icon: string;
  title: string;
  to: string;
}

/** The site's mini-games, in the order the hub and the games page list them. */
export const GAMES: readonly Game[] = [
  {
    description: "components.game.sidebarPromo.airriddle",
    icon: "i-fluent-question-circle-24-regular",
    title: "page.game.airriddle.title",
    to: "/game/airriddle",
  },
  {
    description: "components.game.sidebarPromo.career",
    icon: "i-fluent-trophy-24-regular",
    title: "page.game.career.title",
    to: "/game/career",
  },
  {
    description: "components.game.sidebarPromo.pickems",
    icon: "i-fluent-checkbox-checked-24-regular",
    title: "page.game.pickems.title",
    to: "/game/pickems",
  },
];
