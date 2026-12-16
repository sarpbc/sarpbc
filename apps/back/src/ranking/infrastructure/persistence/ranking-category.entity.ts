import { v4 } from "uuid";

export class RankingCategoryRow {
  id: string = v4();
  declare name: string;
  declare points: number;
}
