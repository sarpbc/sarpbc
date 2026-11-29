import type { TournamentDetailMatch } from "@sarpbc/types";
import { computeChronologicalColumns } from "./columns";
import { finalizeSectionLayout, matchNames, toLayoutMatch } from "./connectors";
import { assignMatchRows } from "./rows";

export const buildBracketSectionLayout = (matches: TournamentDetailMatch[]) => {
  if (matches.length === 0) {
    return null;
  }

  const columns = computeChronologicalColumns(matches);
  const rows = assignMatchRows(matches, columns);
  const maxColumn = Math.max(...columns.values());
  const names = matchNames(matches);

  const layoutMatches = matches.map((match) =>
    toLayoutMatch(match, columns.get(match.id) ?? 0, rows.get(match.id) ?? 0, names),
  );

  return finalizeSectionLayout(matches, layoutMatches, maxColumn);
};
