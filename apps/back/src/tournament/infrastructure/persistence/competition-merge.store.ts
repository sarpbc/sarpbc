import { EntityManager } from "@mikro-orm/postgresql";
import { z } from "zod";
import { mapSequentially } from "../../../common/application/sequentially";
import type {
  CompetitionMergeWriter,
  MergeStageMatch,
  MovedAttachments,
} from "../../application/ports";

const timestamp = z
  .union([z.date(), z.string()])
  .nullable()
  .transform((value) => (value === null ? null : new Date(value)));

const matchRows = z.array(
  z.object({
    begin_at: timestamp,
    id: z.string(),
    name: z.string(),
    pandascore_id: z.number().nullable(),
    participant_id: z.string().nullable(),
    team_id: z.string().nullable(),
  }),
);

const participantRows = z.array(z.object({ id: z.string(), team_id: z.string().nullable() }));

const touched = z.array(z.unknown());

const copyRows = z.tuple([
  z.object({ streams: z.boolean(), viewership: z.boolean(), vods: z.boolean() }),
]);

const remapSql = (table: string, column: string, where: string, pairs: number) => `
  update "${table}" set "${column}" = "seat"."to_id"
  from (values ${Array.from({ length: pairs }, () => "(?, ?)").join(", ")}) as "seat"("from_id", "to_id")
  where "${table}"."${column}" = "seat"."from_id" and ${where}`;

const PARTICIPANT_COLUMNS = [
  ["match_participants", "tournament_participant_id", `"match_participants"."match_id" = ?`],
  ["match_result", "participant_id", `"match_result"."match_id" = ?`],
  ["match", "winner_id", `"match"."id" = ?`],
  ["match", "forfeited_by_id", `"match"."id" = ?`],
  ["match_lineup_player", "participant_id", `"match_lineup_player"."match_id" = ?`],
  ["match_game", "blue_participant_id", `"match_game"."match_id" = ?`],
  ["match_game", "orange_participant_id", `"match_game"."match_id" = ?`],
  ["pickem_choice", "picked_participant_id", `"pickem_choice"."match_id" = ?`],
] as const;

export class CompetitionMergeStore implements CompetitionMergeWriter {
  constructor(private readonly em: EntityManager) {}
  async matches(stageId: string) {
    const rows = matchRows.parse(
      await this.em.execute(
        `select "m"."id", "m"."pandascore_id", "m"."name", "m"."begin_at",
          "p"."id" as "participant_id", "p"."team_id"
        from "match" "m"
        left join "match_participants" "mp" on "mp"."match_id" = "m"."id"
        left join "tournament_participant" "p" on "p"."id" = "mp"."tournament_participant_id"
        where "m"."tournament_id" = ?
        order by "m"."begin_at" asc nulls last, "m"."id", "mp"."id"`,
        [stageId],
      ),
    );

    const byId = new Map<string, MergeStageMatch>();

    for (const row of rows) {
      const match = byId.get(row.id) ?? {
        beginAt: row.begin_at,
        id: row.id,
        name: row.name,
        pandascoreId: row.pandascore_id,
        participants: [],
      };

      if (row.participant_id !== null) {
        match.participants.push({ id: row.participant_id, teamId: row.team_id });
      }

      byId.set(row.id, match);
    }

    return [...byId.values()];
  }
  async participants(stageId: string) {
    const rows = participantRows.parse(
      await this.em.execute(
        `select "id", "team_id" from "tournament_participant" where "tournament_id" = ? order by "id"`,
        [stageId],
      ),
    );

    return rows.map(({ id, team_id }) => ({ id, teamId: team_id }));
  }
  async moveAttachments(
    fromMatchId: string,
    toMatchId: string,
    participants: ReadonlyMap<string, string>,
  ) {
    const games = await this.moveWhenMissing("match_game", fromMatchId, toMatchId);
    const lineups = await this.moveWhenMissing("match_lineup_player", fromMatchId, toMatchId);

    const comments = await this.count(
      `update "reply" set "match_id" = ? where "match_id" = ? returning 1`,
      [toMatchId, fromMatchId],
    );

    const picks = await this.count(
      `update "pickem_choice" set "match_id" = ? where "match_id" = ?
        and "user_id" not in (select "user_id" from "pickem_choice" where "match_id" = ?)
        returning 1`,
      [toMatchId, fromMatchId, toMatchId],
    );

    await this.remap(toMatchId, participants);

    const [copied] = copyRows.parse(
      await this.em.execute(
        `select
          jsonb_array_length("target"."streams") = 0 and jsonb_array_length("source"."streams") > 0 as "streams",
          "target"."viewership" is null and "source"."viewership" is not null as "viewership",
          jsonb_array_length("target"."vods") = 0 and jsonb_array_length("source"."vods") > 0 as "vods"
        from "match" "source", "match" "target"
        where "source"."id" = ? and "target"."id" = ?`,
        [fromMatchId, toMatchId],
      ),
    );

    await this.em.execute(
      `update "match" set
        "streams" = case when jsonb_array_length("match"."streams") = 0 then "source"."streams" else "match"."streams" end,
        "viewership" = coalesce("match"."viewership", "source"."viewership"),
        "vods" = case when jsonb_array_length("match"."vods") = 0 then "source"."vods" else "match"."vods" end
      from "match" "source"
      where "match"."id" = ? and "source"."id" = ?`,
      [toMatchId, fromMatchId],
    );

    return {
      comments,
      games,
      lineups,
      picks,
      streams: Number(copied.streams),
      viewership: Number(copied.viewership),
      vods: Number(copied.vods),
    } satisfies MovedAttachments;
  }
  async moveParticipant(participantId: string, stageId: string) {
    await this.em.execute(
      `update "tournament_participant" set "tournament_id" = ? where "id" = ?`,
      [stageId, participantId],
    );
  }
  async moveMatch(matchId: string, stageId: string, participants: ReadonlyMap<string, string>) {
    await this.em.execute(`update "match" set "tournament_id" = ? where "id" = ?`, [
      stageId,
      matchId,
    ]);
    await this.remap(matchId, participants);
  }
  async removeEvent(eventId: string) {
    await this.em.execute(
      `delete from "tournament_event" where "id" = ?
        and not exists (select 1 from "tournament" where "event_id" = ?)`,
      [eventId, eventId],
    );
  }
  private async count(sql: string, params: unknown[]) {
    return touched.parse(await this.em.execute(sql, params)).length;
  }
  private async moveWhenMissing(
    table: "match_game" | "match_lineup_player",
    fromMatchId: string,
    toMatchId: string,
  ) {
    return await this.count(
      `update "${table}" set "match_id" = ? where "match_id" = ?
        and not exists (select 1 from "${table}" where "match_id" = ?)
        returning 1`,
      [toMatchId, fromMatchId, toMatchId],
    );
  }
  private async remap(matchId: string, participants: ReadonlyMap<string, string>) {
    const pairs = [...participants].filter(([from, to]) => from !== to);

    if (pairs.length === 0) {
      return;
    }

    const values = pairs.flat();

    await mapSequentially(PARTICIPANT_COLUMNS, async ([table, column, where]) => {
      await this.em.execute(remapSql(table, column, where, pairs.length), [...values, matchId]);
    });
  }
}
