import { INTERNAL_API_HEADER, isNonEmptyString, resolveApiBase } from "@sarpbc/utils";

/**
 * Calls the NestJS API from a Nitro route. Nitro routes have no Nuxt app context, so they cannot use `apiFetch`.
 */
export const serverApiFetch = async <T>(url: string) => {
  const config = useRuntimeConfig();
  const token = config.apiInternalToken.trim();
  const serverBase = config.apiBaseServer.trim();

  const headers: Record<string, string> =
    isNonEmptyString(token) && isNonEmptyString(serverBase) ? { [INTERNAL_API_HEADER]: token } : {};

  return await $fetch<T>(url, {
    baseURL: resolveApiBase(config.public.apiBase, serverBase, true),
    headers,
  });
};
