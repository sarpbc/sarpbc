import type { TournamentDetail } from "@sarpbc/types";
import { classifyTournamentBracket, groupMatchesByRound } from "./classify";
import {
  buildUnifiedDoubleEliminationLayout,
  splitDoubleEliminationMatches,
} from "./double-elim-layout";
import { sortMatchesByBeginAt } from "./rows";
import { buildBracketSectionLayout } from "./single-elim-layout";

export const buildTournamentBracketView = (tournament: TournamentDetail) => {
  const format = classifyTournamentBracket(tournament);
  const matches = tournament.matches ?? [];

  switch (format) {
    case "flat-stage": {
      return {
        doubleEliminationLayout: null,
        flatMatches: sortMatchesByBeginAt(matches),
        format,
        groupedMatches: [],
        upperLayout: null,
      };
    }

    case "bracket-missing-links": {
      return {
        doubleEliminationLayout: null,
        flatMatches: [],
        format,
        groupedMatches: groupMatchesByRound(matches),
        upperLayout: null,
      };
    }

    case "linked-single-elimination": {
      return {
        doubleEliminationLayout: null,
        flatMatches: [],
        format,
        groupedMatches: [],
        upperLayout: buildBracketSectionLayout(matches),
      };
    }

    case "linked-double-elimination": {
      const { upper, lower } = splitDoubleEliminationMatches(matches);
      const doubleEliminationLayout = buildUnifiedDoubleEliminationLayout(upper, lower, matches);

      return {
        doubleEliminationLayout,
        flatMatches: [],
        format,
        groupedMatches: [],
        upperLayout: null,
      };
    }

    default: {
      const exhaustiveCheck: never = format;

      return exhaustiveCheck;
    }
  }
};
