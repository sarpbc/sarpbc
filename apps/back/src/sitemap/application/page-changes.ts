import { createHash } from "node:crypto";
import {
  isStaffContractRole,
  matchPath,
  playerPath,
  staffPath,
  teamPath,
  teamRosterPath,
  tournamentEventPath,
  tournamentStagePath,
} from "@sarpbc/utils";
import { matchPublicSlug } from "../../tournament/domain/match";
import type { ContractPageRow, TouchedMatchRow, TouchedStageRow } from "./ports";

const TRANSFERS_PATH = "/transfers";

export interface PageChange {
  subject: string;
  signature: string;
  paths: string[];
}

type SignaturePart = string | number | boolean | null;

const signatureOf = (parts: SignaturePart[]) =>
  createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 16);

const instant = (date: Date | null) => date?.toISOString() ?? null;

export const stageChange = (stage: TouchedStageRow) => {
  const paths = [
    tournamentEventPath(stage.eventSlug),
    ...(stage.hasMatches ? [tournamentStagePath(stage.eventSlug, stage.slug)] : []),
  ];

  return {
    paths,
    signature: signatureOf([...paths, stage.name, instant(stage.beginAt), instant(stage.endAt)]),
    subject: `stage:${stage.id}`,
  } satisfies PageChange;
};

export const matchChange = (match: TouchedMatchRow) => {
  const path = matchPath(match.publicId, matchPublicSlug(match));
  const { slug, event } = match.tournament;
  const result = match.status === "finished" ? [match.winnerId, ...match.scores] : [];

  return {
    paths: [
      path,
      tournamentEventPath(event.slug),
      tournamentStagePath(event.slug, slug),
      ...match.teamSlugs.map((teamSlug) => teamPath(teamSlug)),
    ],
    signature: signatureOf([path, match.status, instant(match.beginAt), ...result]),
    subject: `match:${match.id}`,
  } satisfies PageChange;
};

export const contractChange = (contract: ContractPageRow, now: Date) => {
  const { playerSlug, teamSlug, role, startDate, endDate } = contract;

  return {
    paths: [
      playerPath(playerSlug),
      ...(isStaffContractRole(role) ? [staffPath(playerSlug)] : []),
      teamPath(teamSlug),
      teamRosterPath(teamSlug),
      TRANSFERS_PATH,
    ],
    signature: signatureOf([
      playerSlug,
      teamSlug,
      role,
      instant(startDate),
      instant(endDate),
      startDate <= now,
      endDate !== null && endDate <= now,
    ]),
    subject: `contract:${contract.id}`,
  } satisfies PageChange;
};
