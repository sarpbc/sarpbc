import { existsSync } from "node:fs";
import path from "node:path";
import type { MatchDetailResponse, MatchDetailWire } from "~/types/matches";
import { matchDetailFromWire } from "~/utils/match-detail";
import { serverApiFetch } from "./api";
import { getMatchParticipantScore } from "~/utils/match-score";
import { TBD_LABEL } from "~/utils/tbd-label";
import { rethrowApiError } from "./api-error";
import { resolveMatchDiscoveryStatus } from "~/utils/match-discovery-analytics";
import { participantName, tournamentStageLabel } from "@sarpbc/utils";

const MATCH_OG_FONT_FAMILY = "Inter";
const MATCH_OG_FONT_FILES = ["Inter-Regular.ttf", "Inter-Bold.ttf"] as const;

const escapeXml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

const truncate = (value: string, maxLength: number) => {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength - 1)}…`;
};

const getParticipantScore = (match: MatchDetailResponse["match"], participantId: string) =>
  getMatchParticipantScore(match.results, participantId);

export const buildMatchOgSvg = (matchDetail: MatchDetailResponse) => {
  const { match } = matchDetail;
  const participants = match.participants ?? [];
  const [teamA, teamB] = participants;
  const teamAName = truncate(teamA ? participantName(teamA) : TBD_LABEL, 28);
  const teamBName = truncate(teamB ? participantName(teamB) : TBD_LABEL, 28);
  const tournament = truncate(tournamentStageLabel(match.tournament), 48);
  const status = resolveMatchDiscoveryStatus(match);

  let centerLine = "vs";

  if (status === "finished" || status === "live") {
    const scoreA = teamA ? getParticipantScore(match, teamA.id) : null;
    const scoreB = teamB ? getParticipantScore(match, teamB.id) : null;
    centerLine = `${scoreA ?? "-"} - ${scoreB ?? "-"}`;
  }

  let statusLine = "Upcoming match";

  if (status === "live") {
    statusLine = "Live now";
  } else if (status === "finished") {
    statusLine = "Final score";
  } else if (match.beginAt) {
    statusLine = new Date(match.beginAt).toLocaleDateString("en-US", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#09090b"/>
      <stop offset="100%" stop-color="#18181b"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="48" y="48" width="1104" height="534" rx="24" fill="#18181b" stroke="#27272a"/>
  <text x="600" y="120" fill="#a1a1aa" font-family="${MATCH_OG_FONT_FAMILY}" font-size="28" text-anchor="middle">${escapeXml(tournament)}</text>
  <text x="600" y="290" fill="#fafafa" font-family="${MATCH_OG_FONT_FAMILY}" font-size="56" font-weight="700" text-anchor="middle">${escapeXml(teamAName)}</text>
  <text x="600" y="360" fill="#3b82f6" font-family="${MATCH_OG_FONT_FAMILY}" font-size="44" font-weight="700" text-anchor="middle">${escapeXml(centerLine)}</text>
  <text x="600" y="430" fill="#fafafa" font-family="${MATCH_OG_FONT_FAMILY}" font-size="56" font-weight="700" text-anchor="middle">${escapeXml(teamBName)}</text>
  <text x="600" y="500" fill="#a1a1aa" font-family="${MATCH_OG_FONT_FAMILY}" font-size="24" text-anchor="middle">${escapeXml(statusLine)}</text>
  <text x="600" y="560" fill="#71717a" font-family="${MATCH_OG_FONT_FAMILY}" font-size="22" text-anchor="middle">sarpbc.org</text>
</svg>`;
};

const resolveMatchOgFontFiles = () => {
  const dirs = [
    path.join(process.cwd(), "public", "fonts", "og"),
    path.join(process.cwd(), "apps", "front", "public", "fonts", "og"),
  ];

  for (const dir of dirs) {
    const files = MATCH_OG_FONT_FILES.map((name) => path.join(dir, name));

    if (files.every((file) => existsSync(file))) {
      return files;
    }
  }

  throw new Error(`Match OG fonts missing (looked in: ${dirs.join(", ")})`);
};

export const getMatchOgResvgFontOptions = () => ({
  defaultFontFamily: MATCH_OG_FONT_FAMILY,
  fontFiles: resolveMatchOgFontFiles(),
  // WARNING: Alpine runtime images have no system fonts, and Resvg drops <text> when none resolve.
  loadSystemFonts: false,
});

export const fetchMatchDetailForOg = async (id: string) => {
  try {
    return matchDetailFromWire(await serverApiFetch<MatchDetailWire>(`/matches/${id}`));
  } catch (error) {
    return rethrowApiError(error, {
      badGateway: "Could not load match for OG image",
      notFound: "Match not found",
    });
  }
};
