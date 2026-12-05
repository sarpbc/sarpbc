import type { MatchListItem } from "@sarpbc/types";
import { participantName, tournamentStageLabel } from "@sarpbc/utils";
import { getMatchParticipantScore } from "~/utils/match-score";

const SEO_TITLE_MAX_LENGTH = 60;

/** Fits a title into what search results show: the suffixed title, else the bare title, else its lead before ` | `, else the bare title cut on a word. */
export const fitSeoTitle = (suffixed: string, bare: string) => {
  if (suffixed.length <= SEO_TITLE_MAX_LENGTH) {
    return suffixed;
  }

  if (bare.length <= SEO_TITLE_MAX_LENGTH) {
    return bare;
  }

  const [lead = ""] = bare.split(" | ");

  if (lead.length > 0 && lead.length <= SEO_TITLE_MAX_LENGTH) {
    return lead;
  }

  const cut = bare.slice(0, SEO_TITLE_MAX_LENGTH);
  const lastSpace = cut.lastIndexOf(" ");

  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:|–—-]+$/u, "")}…`;
};

/** Message params for a finished match's score line, or null when a side or score is missing. */
export const matchResultParams = (match: MatchListItem) => {
  const [first, second] = match.participants;

  if (!first || !second) {
    return null;
  }

  const scoreA = getMatchParticipantScore(match.results, first.id);
  const scoreB = getMatchParticipantScore(match.results, second.id);
  const teamA = participantName(first);
  const teamB = participantName(second);

  if (scoreA === null || scoreB === null || !teamA || !teamB) {
    return null;
  }

  return { scoreA, scoreB, teamA, teamB, tournament: tournamentStageLabel(match.tournament) };
};
