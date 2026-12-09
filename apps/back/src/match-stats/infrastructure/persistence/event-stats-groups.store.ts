import { EntityManager } from "@mikro-orm/postgresql";
import { z } from "zod";
import type { EventStatsGroups } from "../../application/ports";
import { EventBallchasingGroup } from "./event-ballchasing-group.entity";

const awaitingRows = z.array(z.object({ event_id: z.string(), group_id: z.string() }));

const AWAITING_SQL = (oneMatch: boolean) => `
  select distinct "g"."event_id", "g"."group_id"
  from "event_ballchasing_group" "g"
  join "tournament" "t" on "t"."event_id" = "g"."event_id"
  join "match" "m" on "m"."tournament_id" = "t"."id"
  where ("m"."status" = 'finished' or "m"."end_at" is not null)
    and "m"."forfeited_by_id" is null
    and coalesce("m"."end_at", "m"."begin_at") >= ?
    and exists (select 1 from "match_result" "r" where "r"."match_id" = "m"."id")
    and not exists (select 1 from "match_game" "mg" where "mg"."match_id" = "m"."id")
    ${oneMatch ? `and "m"."id" = ?` : ""}`;

export class MikroOrmEventStatsGroups implements EventStatsGroups {
  constructor(private readonly em: EntityManager) {}

  async group(eventId: string) {
    const row = await this.em.findOne(EventBallchasingGroup, { event: eventId }, { refresh: true });

    return row?.groupId ?? null;
  }

  async setGroup(eventId: string, groupId: string | null) {
    if (groupId === null) {
      await this.em.nativeDelete(EventBallchasingGroup, { event: eventId });

      return;
    }

    await this.em.upsert(
      EventBallchasingGroup,
      { event: eventId, groupId, updatedAt: new Date() },
      { onConflictAction: "merge", onConflictFields: ["event"] },
    );
  }

  async awaitingStats(since: Date, matchId?: string) {
    const rows = awaitingRows.parse(
      await this.em
        .getConnection()
        .execute(
          AWAITING_SQL(matchId !== undefined),
          matchId === undefined ? [since] : [since, matchId],
        ),
    );

    return rows.map((row) => ({ eventId: row.event_id, groupId: row.group_id }));
  }
}
