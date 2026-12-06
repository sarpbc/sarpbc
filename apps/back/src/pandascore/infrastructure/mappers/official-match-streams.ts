import type { OfficialMatchStream } from "../../../tournament/domain/official-match-stream";
import type { MatchStreamDto } from "../dto/match.dto";

const MAX_OFFICIAL_STREAMS = 12;

const isHttpUrl = (value: string) => {
  try {
    const parsed = new URL(value);

    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

export const mapOfficialMatchStreams = (streams: MatchStreamDto[] = []) => {
  const official = new Map<string, OfficialMatchStream>();

  for (const stream of streams) {
    const url = stream.raw_url.trim();

    if (stream.official && isHttpUrl(url) && !official.has(url)) {
      official.set(url, { language: stream.language.trim(), main: stream.main, url });
    }
  }

  return [...official.values()].slice(0, MAX_OFFICIAL_STREAMS);
};
