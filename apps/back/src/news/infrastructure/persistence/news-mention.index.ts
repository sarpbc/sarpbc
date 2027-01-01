import type { EntityManager } from "@mikro-orm/postgresql";
import { extractNewsMentionRefs } from "@sarpbc/utils";
import type { NewsMention as Mention, NewsMentionRefs } from "@sarpbc/utils";
import { z } from "zod";
import { frontUrl } from "../../../infrastructure/config/env.validation";
import { NewsMention } from "./news-mention.entity";

const slugRows = z.array(z.object({ slug: z.string() }));
const mergedSlugRows = z.array(z.object({ kept: z.string(), merged: z.string() }));

const placeholders = (values: readonly string[]) => values.map(() => "?").join(", ");

export class MikroNewsMentionIndex {
  constructor(private readonly em: EntityManager) {}

  async reindex(articleId: string, contents: readonly (string | null)[]) {
    const refs = extractNewsMentionRefs(contents, frontUrl());
    const eventSlugs = await this.eventSlugs(refs);

    const players = await this.keptSlugs("player", refs.players);
    const teams = await this.keptSlugs("team", refs.teams);

    const mentions: Mention[] = [
      ...players.map((slug) => ({ kind: "player" as const, slug })),
      ...teams.map((slug) => ({ kind: "team" as const, slug })),
      ...eventSlugs.map((slug) => ({ kind: "tournament" as const, slug })),
    ];

    await this.em.nativeDelete(NewsMention, { article: articleId });

    if (mentions.length > 0) {
      await this.em.insertMany(
        NewsMention,
        mentions.map((mention) => ({ ...mention, article: articleId })),
      );
    }
  }

  private async keptSlugs(table: "player" | "team", slugs: readonly string[]) {
    if (slugs.length === 0) {
      return [];
    }

    const rows = mergedSlugRows.parse(
      await this.em.execute(
        `select "merged"."slug" as "merged", "kept"."slug" as "kept" from "${table}" "merged" join "${table}" "kept" on "kept"."id" = "merged"."merged_into_id" where "merged"."slug" in (${placeholders(slugs)})`,
        [...slugs],
      ),
    );

    const kept = new Map(rows.map((row) => [row.merged, row.kept]));

    return [...new Set(slugs.map((slug) => kept.get(slug) ?? slug))];
  }

  private async eventSlugs({ eventSlugs, tournamentIds, matchIds }: NewsMentionRefs) {
    const queries = [
      ...(tournamentIds.length > 0
        ? [
            `select "e"."slug" from "tournament_event" "e" where "e"."id" in (${placeholders(tournamentIds)})`,
            `select "e"."slug" from "tournament" "t" join "tournament_event" "e" on "e"."id" = "t"."event_id" where "t"."id" in (${placeholders(tournamentIds)})`,
          ]
        : []),
      ...(matchIds.length > 0
        ? [
            `select "e"."slug" from "match" "m" join "tournament" "t" on "t"."id" = "m"."tournament_id" join "tournament_event" "e" on "e"."id" = "t"."event_id" where "m"."id" in (${placeholders(matchIds)})`,
          ]
        : []),
    ];

    if (queries.length === 0) {
      return eventSlugs;
    }

    const rows = slugRows.parse(
      await this.em.execute(queries.join(" union "), [
        ...tournamentIds,
        ...tournamentIds,
        ...matchIds,
      ]),
    );

    return [...new Set([...eventSlugs, ...rows.map((row) => row.slug)])];
  }
}
