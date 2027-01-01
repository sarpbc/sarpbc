import type { MatchListItem } from "@sarpbc/types";
import { participantName, tournamentStageLabel } from "@sarpbc/utils";
import { getMatchParticipantScore } from "~/utils/match-score";

export const SEO_TITLE_MAX_LENGTH = 60;

export const fitSeoTitle = (...titles: string[]) =>
  titles.find((title) => title.length <= SEO_TITLE_MAX_LENGTH) ?? titles.at(-1) ?? "";

const SEO_DESCRIPTION_MAX_LENGTH = 155;

export const fitSeoDescription = (...sentences: (string | null)[]) => {
  let description = "";

  for (const sentence of sentences.filter((candidate) => candidate !== null)) {
    const next = description ? `${description} ${sentence}` : sentence;

    if (description === "" || next.length <= SEO_DESCRIPTION_MAX_LENGTH) {
      description = next;
    }
  }

  return description;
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
