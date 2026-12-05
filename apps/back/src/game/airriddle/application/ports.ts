import type { DailyRiddle } from "../domain/airriddle";

export interface DailyRiddles {
  findTodaysRiddle: (start: Date) => Promise<DailyRiddle | null>;
  save: (riddle: DailyRiddle) => Promise<void>;
}

export interface RiddleTeam {
  name: string;
  slug: string;
  imageUrl: string | null;
  darkModeImageUrl: string | null;
  logoLightUrl: string | null;
  logoDarkUrl: string | null;
}

export interface RiddlePlayer {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  nationality: string | null;
  team: RiddleTeam | null;
}

export interface RiddlePlayers {
  getRandomPlayer: () => Promise<{ id: string; name: string } | null>;
  find: (options: { name: string }) => Promise<{ name: string }[]>;
  findById: (id: string) => Promise<RiddlePlayer | null>;
}

export interface RiddleRuntime {
  dayStart: () => Date;
  now: () => Date;
  id: () => string;
  skipped: () => void;
  error: (error: Error) => void;
}
