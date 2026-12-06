import type { TournamentEvent, TournamentListItem } from "@sarpbc/types";
import { tournamentEventPath } from "@sarpbc/utils";
import { SITE_ORIGIN } from "@sarpbc/ui/config";
import { SCHEMA_ORG } from "./json-ld";
import type { JsonLdNode } from "./json-ld";

interface ListItemLd extends JsonLdNode {
  "@type": "ListItem";
  position: number;
  name: string;
  url: string;
}

interface ItemListLd extends JsonLdNode {
  "@type": "ItemList";
  name: string;
  url: string;
  numberOfItems: number;
  itemListElement: ListItemLd[];
}

export const buildTournamentItemList = (options: {
  events: TournamentEvent<TournamentListItem>[];
  total: number;
  positionOffset: number;
}) =>
  ({
    "@context": SCHEMA_ORG,
    "@type": "ItemList",
    itemListElement: options.events.map((event, index) => ({
      "@type": "ListItem",
      name: event.name,
      position: options.positionOffset + index + 1,
      url: `${SITE_ORIGIN}${tournamentEventPath(event.slug)}`,
    })),
    name: "Rocket League tournaments",
    numberOfItems: options.total,
    url: `${SITE_ORIGIN}/tournaments`,
  }) satisfies ItemListLd;
