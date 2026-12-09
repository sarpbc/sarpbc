import { EntityManager } from "@mikro-orm/postgresql";
import type { StatsImportStore } from "../../application/ports";
import { ACTIVE_IMPORT_STATUSES } from "../../domain/stats-import";
import type { StatsImport } from "../../domain/stats-import";
import { MatchStatsImport } from "./match-stats-import.entity";

const toImport = (row: MatchStatsImport) => ({
  createdAt: row.createdAt,
  error: row.error,
  eventId: row.event.id,
  finishedAt: row.finishedAt,
  groupId: row.groupId,
  id: row.id,
  items: [...row.items],
  processed: row.processed,
  startedAt: row.startedAt,
  status: row.status,
  total: row.total,
});

export class MikroOrmStatsImportStore implements StatsImportStore {
  constructor(private readonly em: EntityManager) {}

  async create({ eventId, ...statsImport }: StatsImport) {
    this.em.create(MatchStatsImport, { ...statsImport, event: eventId });
    await this.em.flush();
  }

  async load(id: string) {
    const row = await this.em.findOne(MatchStatsImport, id, { refresh: true });

    return row ? toImport(row) : null;
  }

  async save(statsImport: StatsImport) {
    const row = await this.em.findOneOrFail(MatchStatsImport, statsImport.id);
    this.em.assign(row, {
      error: statsImport.error,
      finishedAt: statsImport.finishedAt,
      items: [...statsImport.items],
      processed: statsImport.processed,
      startedAt: statsImport.startedAt,
      status: statsImport.status,
      total: statsImport.total,
    });
    await this.em.flush();
  }

  async latest(eventId: string, limit: number) {
    const rows = await this.em.find(
      MatchStatsImport,
      { event: eventId },
      { limit, orderBy: { createdAt: "DESC" } },
    );

    return rows.map(toImport);
  }

  async prune(eventId: string, keep: number) {
    const kept = await this.em.find(
      MatchStatsImport,
      { event: eventId },
      { fields: ["id"], limit: keep, orderBy: { createdAt: "DESC" } },
    );

    await this.em.nativeDelete(MatchStatsImport, {
      event: eventId,
      id: { $nin: kept.map(({ id }) => id) },
    });
  }

  async failUnfinished(error: string) {
    return await this.em.nativeUpdate(
      MatchStatsImport,
      { status: { $in: [...ACTIVE_IMPORT_STATUSES] } },
      { error, finishedAt: new Date(), status: "failed" },
    );
  }
}
