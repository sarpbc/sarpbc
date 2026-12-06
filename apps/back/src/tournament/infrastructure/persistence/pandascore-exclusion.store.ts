import { EntityManager } from "@mikro-orm/postgresql";
import type { PandascoreExclusion as PandascoreExclusionItem } from "@sarpbc/types";
import { User } from "../../../user/infrastructure/user-persistence";
import type {
  PandascoreExclusionEntry,
  PandascoreExclusionRef,
} from "../../domain/pandascore-exclusion";
import type {
  PandascoreExclusionQueries,
  PandascoreExclusionWriter,
} from "../../application/ports";
import { PandascoreExclusion as PandascoreExclusionRow } from "./pandascore-exclusion.entity";

export class PandascoreExclusionStore
  implements PandascoreExclusionQueries, PandascoreExclusionWriter
{
  constructor(private readonly em: EntityManager) {}
  async list() {
    const rows = await this.em.find(
      PandascoreExclusionRow,
      {},
      { orderBy: { createdAt: "DESC", pandascoreId: "ASC" }, populate: ["excludedBy"] },
    );

    return rows.map(
      (row) =>
        ({
          createdAt: row.createdAt.toISOString(),
          excludedBy: row.excludedBy
            ? { id: row.excludedBy.id, name: row.excludedBy.userName }
            : null,
          kind: row.kind,
          name: row.name,
          pandascoreId: row.pandascoreId,
        }) satisfies PandascoreExclusionItem,
    );
  }
  async excludedIds() {
    const rows = await this.em.find(
      PandascoreExclusionRow,
      {},
      { fields: ["kind", "pandascoreId"] },
    );

    const idsOf = (kind: PandascoreExclusionItem["kind"]) =>
      new Set(rows.flatMap((row) => (row.kind === kind ? [row.pandascoreId] : [])));

    return { series: idsOf("serie"), tournaments: idsOf("tournament") };
  }
  async excluded({ kind, pandascoreId }: PandascoreExclusionRef) {
    return (await this.em.count(PandascoreExclusionRow, { kind, pandascoreId })) > 0;
  }
  async add({ kind, pandascoreId, name, excludedById }: PandascoreExclusionEntry) {
    if (await this.excluded({ kind, pandascoreId })) {
      return;
    }

    const row = Object.assign(new PandascoreExclusionRow(), {
      excludedBy: excludedById === null ? null : this.em.getReference(User, excludedById),
      kind,
      name,
      pandascoreId,
    });

    this.em.persist(row);
  }
  async remove({ kind, pandascoreId }: PandascoreExclusionRef) {
    return (await this.em.nativeDelete(PandascoreExclusionRow, { kind, pandascoreId })) > 0;
  }
}
