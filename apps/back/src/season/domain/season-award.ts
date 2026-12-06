import type { SeasonAwardType } from "@sarpbc/types";
import {
  SEASON_AWARD_PRESENTER_MAX_LENGTH,
  SEASON_AWARD_REGION_MAX_LENGTH,
  SEASON_AWARD_SOURCE_URL_MAX_LENGTH,
  isForbiddenSourceHost,
} from "@sarpbc/utils";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { optionalText } from "./season-archive";

export interface SeasonAwardFields {
  awardType: SeasonAwardType;
  region: string | null;
  presentedBy: string | null;
  sourceUrl: string;
}

export const SEASON_AWARD_LABELS = {
  regional_mvp: "Regional MVP",
  regular_season_mvp: "Regular Season MVP",
  season_mvp: "Season MVP",
} as const satisfies Record<SeasonAwardType, string>;

const parseRegion = (awardType: SeasonAwardType, value: string | null | undefined) => {
  const region = optionalText(value, SEASON_AWARD_REGION_MAX_LENGTH, "region");
  const label = SEASON_AWARD_LABELS[awardType];

  switch (awardType) {
    case "season_mvp": {
      if (region !== null) {
        throw new InvalidInputError(`A ${label} covers the whole season and has no region.`);
      }

      return region;
    }

    case "regular_season_mvp": {
      return region;
    }

    case "regional_mvp": {
      if (region === null) {
        throw new InvalidInputError(`A ${label} names its region.`);
      }

      return region;
    }

    default: {
      const exhaustive: never = awardType;

      return exhaustive;
    }
  }
};

export const parseSeasonAwardSource = (value: string) => {
  const sourceUrl = value.trim();

  if (sourceUrl.length > SEASON_AWARD_SOURCE_URL_MAX_LENGTH) {
    throw new InvalidInputError(
      `The award source has at most ${SEASON_AWARD_SOURCE_URL_MAX_LENGTH} characters.`,
    );
  }

  if (!URL.canParse(sourceUrl) || !/^https?:$/u.test(new URL(sourceUrl).protocol)) {
    throw new InvalidInputError("The award source must be an http(s) URL.");
  }

  if (isForbiddenSourceHost(new URL(sourceUrl).hostname)) {
    throw new InvalidInputError(
      "Liquipedia and BLAST.tv are not accepted sources; cite the official announcement.",
    );
  }

  return sourceUrl;
};

export const parseSeasonAward = (input: {
  awardType: SeasonAwardType;
  region?: string | null;
  presentedBy?: string | null;
  sourceUrl: string;
}) => {
  const sourceUrl = parseSeasonAwardSource(input.sourceUrl);

  return {
    awardType: input.awardType,
    presentedBy: optionalText(input.presentedBy, SEASON_AWARD_PRESENTER_MAX_LENGTH, "presenter"),
    region: parseRegion(input.awardType, input.region),
    sourceUrl,
  };
};
