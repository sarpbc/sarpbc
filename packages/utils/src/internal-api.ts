import { isNonEmptyString } from "./text";

export const INTERNAL_API_HEADER = "x-sarpbc-internal";
export const INTERNAL_CLIENT_HEADER = "x-sarpbc-client";

const trimSlash = (value: string) => {
  let end = value.length;

  while (end > 0 && value.codePointAt(end - 1) === 47) {
    end -= 1;
  }

  return end === value.length ? value : value.slice(0, end);
};

export const resolveApiBase = (
  publicBase: string,
  serverBase: string | undefined,
  onServer: boolean,
) => {
  const server = onServer ? serverBase?.trim() : undefined;

  return trimSlash(isNonEmptyString(server) ? server : publicBase.trim());
};
