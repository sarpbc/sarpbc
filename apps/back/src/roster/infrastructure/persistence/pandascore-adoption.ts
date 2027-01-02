import type { EntityManager } from "@mikro-orm/postgresql";
import { Player } from "./player.entity";
import { Team } from "./team.entity";
import { TeamAlias } from "./team-alias.entity";

// WARNING: adopt only rows stored before the PandaScore id was recorded, never start.gg rows, or their start.gg credit is lost.
const adoptable = (slug: string) => ({
  mergedInto: null,
  pandascoreId: null,
  slug,
  source: { $ne: "startgg" as const },
});

/**
 * PandaScore renames player slugs and has given one player's slug a different person's
 * name (`zen-aidan-hui` is Alexis "zen" Bernier), so the PandaScore id is the identity.
 */
export const findPandascorePlayer = async (
  em: Pick<EntityManager, "findOne">,
  pandascoreId: number,
  slug: string,
) => {
  const byId = await em.findOne(Player, { pandascoreId });

  if (byId) {
    return byId;
  }

  return await em.findOne(Player, adoptable(slug));
};

export const findPandascoreTeam = async (
  em: Pick<EntityManager, "findOne">,
  pandascoreId: number | undefined,
  slug: string,
) => {
  const byId = pandascoreId === undefined ? null : await em.findOne(Team, { pandascoreId });

  return await (byId ?? em.findOne(Team, adoptable(slug)));
};

export const findAliasedPandascoreTeam = async (
  em: Pick<EntityManager, "findOne">,
  pandascoreId: number | undefined,
) => {
  if (pandascoreId === undefined || (await em.findOne(Team, { pandascoreId }))) {
    return null;
  }

  const alias = await em.findOne(TeamAlias, { pandascoreId });

  return alias ? alias.team.id : null;
};

const keptTeamId = (team: Team) => team.mergedInto?.id ?? team.id;

/** A merged team resolves to the team it was merged into; an id on a team wins over an alias. */
export const pandascoreTeamIds = async (
  em: Pick<EntityManager, "find">,
  pandascoreIds: readonly number[],
) => {
  const ids = [...new Set(pandascoreIds)];

  if (ids.length === 0) {
    return new Map<number, string>();
  }

  const [teams, aliases] = await Promise.all([
    em.find(Team, { pandascoreId: { $in: ids } }, { populate: ["mergedInto"] }),
    em.find(TeamAlias, { pandascoreId: { $in: ids } }, { populate: ["team.mergedInto"] }),
  ]);

  return new Map<number, string>([
    ...aliases.flatMap(({ pandascoreId, team }) =>
      pandascoreId === null ? [] : [[pandascoreId, keptTeamId(team)] as const],
    ),
    ...teams.flatMap((team) =>
      team.pandascoreId === null ? [] : [[team.pandascoreId, keptTeamId(team)] as const],
    ),
  ]);
};

export const availablePlayerSlug = async (
  em: Pick<EntityManager, "findOne">,
  pandascoreId: number,
  slug: string,
) => {
  const taken = await em.findOne(Player, { slug });

  return taken ? `${slug}-${pandascoreId}` : slug;
};

export const availableTeamSlug = async (
  em: Pick<EntityManager, "findOne">,
  pandascoreId: number | undefined,
  slug: string,
) =>
  pandascoreId !== undefined && (await em.findOne(Team, { slug }))
    ? `${slug}-${pandascoreId}`
    : slug;
