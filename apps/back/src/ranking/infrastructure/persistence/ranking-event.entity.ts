import { v4 } from "uuid";
import type { TournamentEvent } from "../../../tournament/infrastructure/competition-persistence";
import type { RankingCategoryRow } from "./ranking-category.entity";

export class RankingEventRow {
  id: string = v4();
  declare event: TournamentEvent;
  declare category: RankingCategoryRow;
}
