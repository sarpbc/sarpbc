import type { EventGroup, EventStatsGroups } from "./ports";

export class MemoryEventGroups implements EventStatsGroups {
  readonly groups: Map<string, string>;
  /** What `awaitingStats` answers, per match id; `"*"` lists every awaiting event. */
  readonly awaiting = new Map<string, EventGroup[]>();
  readonly awaitingCalls: { since: Date; matchId?: string }[] = [];

  constructor(groups?: Record<string, string>) {
    this.groups = new Map(Object.entries(groups ?? { e1: "pilot-abc123" }));
  }

  async group(eventId: string) {
    return this.groups.get(eventId) ?? null;
  }

  async setGroup(eventId: string, groupId: string | null) {
    if (groupId === null) {
      this.groups.delete(eventId);
    } else {
      this.groups.set(eventId, groupId);
    }
  }

  async awaitingStats(since: Date, matchId?: string) {
    this.awaitingCalls.push({ matchId, since });

    return this.awaiting.get(matchId ?? "*") ?? [];
  }
}
