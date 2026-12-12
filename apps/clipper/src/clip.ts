import type { Clip, ClipMoment, MomentKind } from "./api.ts";

const RANK: Record<MomentKind, number> = { epicSave: 3, goal: 4, manual: 1, save: 2 };

/** The play a clip is about: its goal, else its best save. */
export const headlineOf = (clip: Clip) => {
  let best: ClipMoment | null = null;

  for (const moment of clip.moments) {
    if (best === null || RANK[moment.kind] > RANK[best.kind]) {
      best = moment;
    }
  }

  return best;
};

/** What a clip shows of the player it was made for: an assisted goal is their assist. */
export type PlayKind = MomentKind | "assist";

export const playKindOf = (clip: Clip): PlayKind | null => {
  const headline = headlineOf(clip);

  if (headline === null) {
    return null;
  }

  return headline.kind === "goal" &&
    headline.assister !== null &&
    headline.assister === clip.localPlayer
    ? "assist"
    : headline.kind;
};

const QUEUES: ReadonlyMap<number, "casual" | "private" | "ranked" | "tournament"> = new Map([
  [1, "casual"],
  [2, "casual"],
  [3, "casual"],
  [6, "private"],
  [10, "ranked"],
  [11, "ranked"],
  [13, "ranked"],
  [34, "tournament"],
]);

/** The queue a match came from, when its playlist is a known one. */
export const queueOf = (clip: Clip) =>
  clip.playlist === null ? null : (QUEUES.get(clip.playlist) ?? null);

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** How long ago a moment was, in the words of a locale. */
export const formatAgo = (locale: string, timestamp: number, now: number) => {
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const elapsed = Math.max(0, now - timestamp);

  if (elapsed < HOUR) {
    return format.format(-Math.floor(elapsed / MINUTE), "minute");
  }

  return elapsed < DAY
    ? format.format(-Math.floor(elapsed / HOUR), "hour")
    : format.format(-Math.floor(elapsed / DAY), "day");
};

export const formatTimecode = (seconds: number) => {
  const whole = Math.max(0, Math.floor(seconds));
  const tenths = Math.floor((Math.max(0, seconds) - whole) * 10);

  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}.${tenths}`;
};
