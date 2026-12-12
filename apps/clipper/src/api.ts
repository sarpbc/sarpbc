import { invoke } from "@tauri-apps/api/core";

export type MomentKind = "goal" | "save" | "epicSave" | "manual";

export const QUEUES = ["ranked", "casual", "private", "tournament", "other"] as const;

/** The kind of queue a match came from; `other` covers extra modes and unknown playlists. */
export type Queue = (typeof QUEUES)[number];

export interface ClipMoment {
  assister: string | null;
  /** Seconds from the start of the clip. */
  at: number;
  kind: MomentKind;
  player: string;
  speedKph: number | null;
  team: number;
}

export interface Clip {
  arena: string;
  clockSeconds: number;
  /** Milliseconds since the Unix epoch. */
  createdAt: number;
  duration: number;
  /** The score when the match ended, blue first. */
  finalScore: [number, number];
  id: string;
  interest: number;
  /** The team the clips were made for: 0 is blue, 1 is orange. */
  localPlayer: string | null;
  localTeam: number | null;
  matchId: string;
  moments: ClipMoment[];
  overtime: boolean;
  queue: Queue;
  score: [number, number];
  teamNames: [string, string];
  /** Players on the fuller team: 2 for a 2v2. */
  teamSize: number;
  thumbnailPath: string;
  videoPath: string;
}

export const SCOPES = ["mine", "team", "everyone"] as const;

export type Scope = (typeof SCOPES)[number];

export const QUALITIES = ["standard", "high", "highest"] as const;

export type Quality = (typeof QUALITIES)[number];

export interface Settings {
  /** The global key that keeps the last seconds of a match, as `Ctrl+Shift+F9`. */
  clipShortcut: string;
  /** The highest rate recorded; a lower one is used when it would judder on the screen. */
  frameRate: number;
  includeReplay: boolean;
  libraryDir: string;
  playerName: string;
  quality: Quality;
  recordedQueues: Queue[];
  scope: Scope;
  /** Kept after a goal or a save. */
  secondsAfter: number;
  /** Kept before a goal or a save, never earlier than its kickoff. */
  secondsBefore: number;
}

export type RecorderState = "connected" | "recording" | "waitingForGame";

export interface Status {
  gameRunning: boolean;
  recorder: RecorderState;
  saving: boolean;
}

export const EXPORT_FORMATS = ["landscape", "verticalFit", "verticalCrop"] as const;

export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export interface ExportRequest {
  clipId: string;
  end: number;
  fileLabel: string;
  format: ExportFormat;
  start: number;
}

export interface ExportProgress {
  clipId: string;
  ratio: number;
}

export const getStatus = async () => await invoke<Status>("get_status");

export const getSettings = async () => await invoke<Settings>("get_settings");

export const saveSettings = async (settings: Settings) =>
  await invoke<null>("save_settings", { settings });

export const listClips = async () => await invoke<Clip[]>("list_clips");

export const deleteClip = async (id: string) => await invoke<null>("delete_clip", { id });

export const exportClip = async (request: ExportRequest) =>
  await invoke<string>("export_clip", { request });

export interface MontageRequest {
  /** In the order they play. */
  clipIds: string[];
  fileLabel: string;
}

export const exportMontage = async (request: MontageRequest) =>
  await invoke<string>("export_montage", { request });

export const copyFile = async (path: string) => await invoke<null>("copy_file", { path });

/** The wording the application shows outside its window. */
export interface Labels {
  clipsReady: string;
  recordingFailed: string;
  savingFailed: string;
  trayOpen: string;
  trayQuit: string;
}

export const localize = async (labels: Labels) => await invoke<null>("localize", { labels });
