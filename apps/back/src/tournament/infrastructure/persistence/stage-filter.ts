import type { TournamentListOptions } from "../../application/inputs";

interface NameMatch {
  $ilike: string;
}

interface StageFilter {
  pickemsEnabled?: boolean;
  source?: { $ne: "startgg" };
  winner?: null;
  event?: { $or: [{ name: NameMatch }, { league: { name: NameMatch } }] };
  $or?: [{ endAt: null }, { endAt: { $gt: Date } }];
}

export const stageFilter = ({
  pickems,
  activeOnly = false,
  redistributableOnly = false,
  name = "",
}: Pick<TournamentListOptions, "pickems" | "activeOnly" | "redistributableOnly" | "name">) => {
  const where: StageFilter = {};

  if (pickems !== undefined) {
    where.pickemsEnabled = pickems;
  }

  if (redistributableOnly) {
    where.source = { $ne: "startgg" };
  }

  if (activeOnly) {
    where.winner = null;
    where.$or = [{ endAt: null }, { endAt: { $gt: new Date() } }];
  }

  const needle = name.trim();

  if (needle) {
    const match = { $ilike: `%${needle}%` };
    where.event = { $or: [{ name: match }, { league: { name: match } }] };
  }

  return where;
};
