import { isoWeekIdFromDate } from "@sarpbc/utils";
import type { NewsArticleListItem } from "~/types/news";

export type NewsFeedEntry =
  | { kind: "article"; article: NewsArticleListItem }
  | { kind: "shortWeek"; week: string; latest: NewsArticleListItem };

/**
 * Folds every short of an ISO week into one entry headed by its newest short.
 * Expects newest-first input, so a past week's entry never changes once the week ends.
 */
export const buildNewsFeed = (items: readonly NewsArticleListItem[]) => {
  const seenWeeks = new Set<string>();
  const entries: NewsFeedEntry[] = [];

  for (const item of items) {
    switch (item.type) {
      case "article": {
        entries.push({ article: item, kind: "article" });
        break;
      }

      case "short": {
        const week = isoWeekIdFromDate(new Date(item.publishedAt));

        if (!seenWeeks.has(week)) {
          seenWeeks.add(week);
          entries.push({ kind: "shortWeek", latest: item, week });
        }

        break;
      }

      default: {
        const _exhaustive: never = item.type;

        return _exhaustive;
      }
    }
  }

  return entries;
};

export const newsFeedEntryDate = (entry: NewsFeedEntry) => {
  switch (entry.kind) {
    case "article": {
      return new Date(entry.article.publishedAt);
    }

    case "shortWeek": {
      return new Date(entry.latest.publishedAt);
    }

    default: {
      const _exhaustive: never = entry;

      return _exhaustive;
    }
  }
};

export interface NewsFeedMonth {
  /** First day of the month, local time. */
  month: Date;
  entries: NewsFeedEntry[];
}

/** Splits a newest-first feed into consecutive calendar months. */
export const groupNewsFeedByMonth = (entries: readonly NewsFeedEntry[]) => {
  const months: NewsFeedMonth[] = [];

  for (const entry of entries) {
    const date = newsFeedEntryDate(entry);
    const month = new Date(date.getFullYear(), date.getMonth(), 1);
    const current = months.at(-1);

    if (current?.month.getTime() === month.getTime()) {
      current.entries.push(entry);
    } else {
      months.push({ entries: [entry], month });
    }
  }

  return months;
};

export const feedEntryKey = (entry: NewsFeedEntry) => {
  switch (entry.kind) {
    case "article": {
      return entry.article.id;
    }

    case "shortWeek": {
      return `week-${entry.week}`;
    }

    default: {
      const _exhaustive: never = entry;

      return _exhaustive;
    }
  }
};
