export const isNonEmptyString = (value: string | null | undefined): value is string =>
  value !== undefined && value !== null && value !== "";

export const isNonEmptyDateInput = (
  value: Date | string | null | undefined,
): value is Date | string => value !== undefined && value !== null && value !== "";

export const cutOnWord = (text: string, maxLength: number) => {
  if (text.length <= maxLength) {
    return text;
  }

  const lastSpace = text.lastIndexOf(" ", maxLength);

  return text.slice(0, lastSpace > 0 ? lastSpace : maxLength).replace(/[\s,;:|–—-]+$/u, "");
};
