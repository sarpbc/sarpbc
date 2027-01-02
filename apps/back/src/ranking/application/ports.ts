import type {
  RankingCategory,
  RankingCategoryInput,
  RankingPlayer,
  RankingSettings,
  RankingTeam,
} from "@sarpbc/types";
import type { RankedSeries } from "../domain/ranking";

export interface WindowEvent {
  id: string;
  name: string;
  slug: string;
  endAt: Date;
  categoryId: string | null;
}

export interface EventSeries extends RankedSeries {
  eventId: string;
}

export interface EventPlayer {
  eventId: string;
  teamId: string;
  playerId: string;
}

export interface ActiveContract {
  teamId: string;
  playerId: string;
  startDate: Date;
  endDate: Date | null;
}

export interface TeamLeague {
  teamId: string;
  leagueSlug: string;
}

export interface RankingSources {
  events: (from: Date, to: Date) => Promise<WindowEvent[]>;
  series: (eventIds: string[]) => Promise<EventSeries[]>;
  lineups: (eventIds: string[]) => Promise<EventPlayer[]>;
  stageRosters: (eventIds: string[]) => Promise<EventPlayer[]>;
  activeContracts: (from: Date) => Promise<ActiveContract[]>;
  latestLeagues: (teamIds: string[], leagueSlugs: string[]) => Promise<TeamLeague[]>;
  teams: (ids: string[]) => Promise<(RankingTeam & { id: string })[]>;
  players: (ids: string[]) => Promise<(RankingPlayer & { id: string })[]>;
}

export interface RankingWeights {
  settings: () => Promise<RankingSettings>;
  saveSettings: (settings: RankingSettings) => Promise<void>;
  categories: () => Promise<RankingCategory[]>;
  category: (id: string) => Promise<RankingCategory | null>;
  saveCategory: (id: string, input: RankingCategoryInput) => Promise<void>;
  removeCategory: (id: string) => Promise<boolean>;
  eventExists: (id: string) => Promise<boolean>;
  classify: (eventId: string, categoryId: string | null) => Promise<void>;
}
