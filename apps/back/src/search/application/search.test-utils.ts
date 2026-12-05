import type { EventListing } from "../../tournament/application/ports";
import type { TournamentListOptions } from "../../tournament/application/inputs";

interface SearchPage {
  name: string;
  limit?: number;
  offset?: number;
}

export class InMemorySearchSource<Row extends { name: string }> {
  constructor(private readonly rows: Row[] = []) {}

  async find({ name, limit, offset = 0 }: SearchPage) {
    const matching = this.rows.filter((row) => row.name.toLowerCase().includes(name.toLowerCase()));

    return matching.slice(offset, limit === undefined ? undefined : offset + limit);
  }

  async searchByName(page: SearchPage) {
    return await this.find(page);
  }
}

export const inMemoryEventSearch = (listings: EventListing[] = []) => {
  const source = new InMemorySearchSource(
    listings.map((listing) => ({ listing, name: listing.event.name })),
  );

  return {
    list: async ({ name = "", limit, offset }: TournamentListOptions) => {
      const rows = await source.find({ limit, name, offset });

      return [rows.map(({ listing }) => listing), rows.length] satisfies [EventListing[], number];
    },
  };
};
