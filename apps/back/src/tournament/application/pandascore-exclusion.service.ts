import { NotFoundError } from "../../common/domain/errors/not-found-error";
import type { PandascoreExclusionRef } from "../domain/pandascore-exclusion";
import type { CompetitionTransaction, PandascoreExclusionQueries } from "./ports";

export class PandascoreExclusionService {
  constructor(
    private readonly reads: Pick<PandascoreExclusionQueries, "list">,
    private readonly transaction: CompetitionTransaction,
  ) {}
  async list() {
    return await this.reads.list();
  }
  /** The next sync or an explicit import may bring the tournament or serie back. */
  async lift(ref: PandascoreExclusionRef) {
    const removed = await this.transaction.run(
      async ({ exclusions }) => await exclusions.remove(ref),
    );

    if (!removed) {
      throw new NotFoundError(`PandaScore ${ref.kind} ${ref.pandascoreId} is not excluded.`);
    }
  }
}
