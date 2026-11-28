import { v4 } from "uuid";

export type LeagueStaffField = "name" | "url";

export class League {
  id = v4();
  pandascoreId: number | null = null;
  name = "";
  slug: string | null = null;
  url: string | null = null;
  sourceUrl: string | null = null;
  staffFields: LeagueStaffField[] = [];
  imageUrl: string | null = null;
  modifiedAt: Date | null = null;
  createdAt = new Date();
  updatedAt = new Date();
}
