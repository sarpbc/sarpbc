import { currencyFractionDigits, isNonEmptyString } from "@sarpbc/utils";

const CURRENCY_CODES = new Map(
  Object.entries({
    "British Pound": "GBP",
    Dollar: "USD",
    Euro: "EUR",
    "Japanese Yen": "JPY",
    Pound: "GBP",
    "US Dollar": "USD",
    "United State Dollar": "USD",
    "United States Dollar": "USD",
    Yen: "JPY",
  }),
);

export const formatPrizepool = (prizepool: string | undefined | null, locale = "en-US") => {
  if (!isNonEmptyString(prizepool)) {
    return "";
  }

  const parts = prizepool.trim().split(" ");

  if (parts.length < 2) {
    return prizepool;
  }

  const amount = Number((parts[0] ?? "").replaceAll(",", ""));

  if (Number.isNaN(amount)) {
    return prizepool;
  }

  const currencyCode = CURRENCY_CODES.get(parts.slice(1).join(" ")) ?? "USD";

  try {
    return new Intl.NumberFormat(locale, {
      currency: currencyCode,
      maximumFractionDigits: 0,
      minimumFractionDigits: 0,
      style: "currency",
    }).format(amount);
  } catch {
    return `$${amount.toLocaleString()}`;
  }
};

export const formatPrizeAmount = (amount: number, currency: string, locale: string) => {
  const fractionDigits = Number.isInteger(amount) ? 0 : currencyFractionDigits(currency);

  return new Intl.NumberFormat(locale, {
    currency,
    maximumFractionDigits: fractionDigits,
    minimumFractionDigits: fractionDigits,
    style: "currency",
  }).format(amount);
};
