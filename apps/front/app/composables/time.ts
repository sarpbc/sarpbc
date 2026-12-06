import { formatTimeAgo } from "@vueuse/core";
import type { UseTimeAgoMessages, UseTimeAgoUnit, UseTimeAgoUnitNamesDefault } from "@vueuse/core";

const RELATIVE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

// WARNING: VueUse switches to "last week" from 6 days, so days must last the whole relative window.
const TIME_AGO_UNITS: UseTimeAgoUnit[] = [
  { max: 60_000, name: "second", value: 1000 },
  { max: 2_760_000, name: "minute", value: 60_000 },
  { max: 72_000_000, name: "hour", value: 3_600_000 },
  { max: RELATIVE_WINDOW_MS + 86_400_000, name: "day", value: 86_400_000 },
  { max: 2_419_200_000, name: "week", value: 604_800_000 },
  { max: 28_512_000_000, name: "month", value: 2_592_000_000 },
  { max: Number.POSITIVE_INFINITY, name: "year", value: 31_536_000_000 },
];

export const formatLocaleTimeAgo = (date: Date) => {
  const { t, locale } = useI18n();

  const now = new Date();

  if (now.getTime() - date.getTime() > RELATIVE_WINDOW_MS) {
    const options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };

    if (date.getFullYear() !== now.getFullYear()) {
      options.year = "numeric";
    }

    return new Intl.DateTimeFormat(locale.value, options).format(date);
  }

  const unit =
    (name: UseTimeAgoUnitNamesDefault, single?: { past: string; future: string }) =>
    (n: number, past: boolean) =>
      n === 1 && single
        ? t(past ? single.past : single.future)
        : `${n} ${t(`timeAgo.${name}${past ? ".past" : ".future"}`, n)}`;

  const messages: UseTimeAgoMessages = {
    day: unit("day", { future: "timeAgo.tomorrow", past: "timeAgo.yesterday" }),
    future: (n) => (/\d/u.test(n) ? t("timeAgo.in", [n]) : n),
    hour: unit("hour"),
    invalid: "",
    justNow: t("timeAgo.just-now"),
    minute: unit("minute"),
    month: unit("month", { future: "timeAgo.next-month", past: "timeAgo.last-month" }),
    past: (n) => (/\d/u.test(n) ? t("timeAgo.ago", [n]) : n),
    second: unit("second"),
    week: unit("week", { future: "timeAgo.next-week", past: "timeAgo.last-week" }),
    year: unit("year", { future: "timeAgo.next-year", past: "timeAgo.last-year" }),
  };

  return formatTimeAgo(date, {
    fullDateFormatter: (value) => value.toLocaleString(),
    messages,
    units: TIME_AGO_UNITS,
  });
};
