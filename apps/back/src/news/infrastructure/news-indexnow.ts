import { CONTENT_LOCALES, newsPath } from "@sarpbc/utils";
import type { IndexNowService } from "../../infrastructure/indexnow/indexnow.service";
import type { NewsIndexing } from "../application/ports";

export class NewsIndexNow implements NewsIndexing {
  constructor(private readonly indexNow: Pick<IndexNowService, "submit">) {}

  async submitNewsSlugs(slugs: string[]) {
    if (slugs.length === 0) {
      return;
    }

    await this.indexNow.submit(
      ["/", ...slugs.map((slug) => newsPath(encodeURIComponent(slug)))],
      CONTENT_LOCALES,
    );
  }
}
