import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { localizedPath } from "@sarpbc/utils";
import type { UiLocale } from "@sarpbc/utils";
import { createLogger } from "evlog";

const ENDPOINT = "https://api.indexnow.org/indexnow";
const MAX_URLS_PER_REQUEST = 10_000;

@Injectable()
export class IndexNowService {
  constructor(private readonly configService: ConfigService) {}

  /** Notifications are sent only in production, with a configured key. */
  get enabled() {
    return this.configService.get<boolean>("production") === true && this.key !== "";
  }

  /**
   * Notifies search engines that each path changed, in each locale. A rejected request or a network
   * failure is logged and resolves to false: it never fails the caller.
   */
  async submit(paths: readonly string[], locales: readonly UiLocale[]) {
    if (!this.enabled || paths.length === 0) {
      return false;
    }

    const log = createLogger({ component: IndexNowService.name });

    try {
      const { origin, host } = new URL(this.configService.getOrThrow<string>("front_url"));

      const urlList = [...new Set(paths)].flatMap((path) =>
        locales.map((locale) => `${origin}${localizedPath(path, locale)}`),
      );

      const statuses = await Promise.all(
        Array.from(
          { length: Math.ceil(urlList.length / MAX_URLS_PER_REQUEST) },
          async (_, index) =>
            await this.post(
              host,
              origin,
              urlList.slice(index * MAX_URLS_PER_REQUEST, (index + 1) * MAX_URLS_PER_REQUEST),
            ),
        ),
      );

      const accepted = statuses.every((status) => status >= 200 && status < 300);
      log.set({ statuses, urlCount: urlList.length });

      if (!accepted) {
        log.warn("IndexNow submission rejected");
      }

      return accepted;
    } catch (error) {
      log.error(error instanceof Error ? error : new Error(String(error)));

      return false;
    } finally {
      log.emit();
    }
  }

  private get key() {
    return this.configService.get<string>("indexnow.key") ?? "";
  }

  private async post(host: string, origin: string, urlList: string[]) {
    const response = await fetch(ENDPOINT, {
      body: JSON.stringify({
        host,
        key: this.key,
        keyLocation: `${origin}/${this.key}.txt`,
        urlList,
      }),
      headers: { "Content-Type": "application/json; charset=utf-8" },
      method: "POST",
      signal: AbortSignal.timeout(5000),
    });

    return response.status;
  }
}
