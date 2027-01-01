import type { EntityManager } from "@mikro-orm/postgresql";
import { extractNewsMentionRefs } from "@sarpbc/utils";
import type { NewsMention as Mention, NewsMentionRefs } from "@sarpbc/utils";
import { z } from "zod";
import { frontUrl } from "../../../infrastructure/config/env.validation";
import { NewsMention } from "./news-mention.entity";

const slugRows = z.array(z.object({ slug: z.string() }));

const placeholders = (values: readonly string[]) => values.map(() => "?").join(", ");

export class MikroNewsMentionIndex {
  constructor(private readonly em: EntityManager) {}

  async reindex(articleId: string, contents: readonly (string | null)[]) {
    const refs = extractNewsMentionRefs(contents, frontUrl());
    const eventSlugs = await this.eventSlugs(refs);

    const mentions: Mention[] = [
      ...refs.players.map((slug) => ({ kind: "player" as const, slug })),
      ...refs.teams.map((slug) => ({ kind: "team" as const, slug })),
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
