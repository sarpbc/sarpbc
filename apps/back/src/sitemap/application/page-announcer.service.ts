import { contractChange, matchChange, stageChange } from "./page-changes";
import type { PageChange } from "./page-changes";
import type { AnnouncedSignatures, PageChangeQueries, PageSubmission } from "./ports";
import { isListedMatch } from "./sitemap.service";

const LOOKBACK_MS = 60 * 60 * 1000;

/**
 * Tells search engines which listed pages changed. A page is announced when what it shows differs
 * from what was last announced, so a failed notification is sent again by the next run and a write
 * that changes nothing sends nothing.
 */
export class PageAnnouncerService {
  constructor(
    private readonly queries: PageChangeQueries,
    private readonly announced: AnnouncedSignatures,
    private readonly submission: PageSubmission,
  ) {}

  async run(now: Date) {
    const since = new Date(now.getTime() - LOOKBACK_MS);

    const [stages, matches, contracts] = await Promise.all([
      this.queries.touchedStages(since),
      this.queries.touchedMatches(since),
      this.queries.contracts(),
    ]);

    const changes = [
      ...stages.map((stage) => stageChange(stage)),
      ...matches.filter((match) => isListedMatch(match)).map((match) => matchChange(match)),
      ...contracts.map((contract) => contractChange(contract, now)),
    ] satisfies PageChange[];

    const known = await this.announced.read(changes.map(({ subject }) => subject));
    const fresh = changes.filter(({ signature }, index) => known[index] !== signature);

    if (fresh.length === 0) {
      return;
    }

    if (await this.submission.submit([...new Set(fresh.flatMap(({ paths }) => paths))])) {
      await this.announced.write(
        new Map(fresh.map(({ subject, signature }) => [subject, signature])),
      );
    }
  }
}
