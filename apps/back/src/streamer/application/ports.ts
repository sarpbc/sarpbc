import type { LiveStreamer } from "@sarpbc/types";
import type { TrackedStreamer } from "../domain/tracked-streamer";

export interface TrackedStreamerStore {
  list: () => Promise<TrackedStreamer[]>;
  add: (login: string, displayName: string | null) => Promise<TrackedStreamer | null>;
  remove: (id: string) => Promise<boolean>;
}

export interface SourceStream {
  login: string;
  displayName: string;
  title: string;
  viewerCount: number;
}

export interface LiveStreamSource {
  findLiveRocketLeague: (logins: readonly string[]) => Promise<SourceStream[]>;
}

export interface LiveStreamSnapshot {
  streams: LiveStreamer[];
  fetchedAt: Date;
}

export interface LiveStreamCache {
  read: () => Promise<LiveStreamSnapshot | null>;
  claimRefresh: () => Promise<string | null>;
  write: (snapshot: LiveStreamSnapshot, claim: string) => Promise<boolean>;
  clear: () => Promise<void>;
}
