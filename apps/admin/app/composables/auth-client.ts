import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { createAuthClient } from "better-auth/vue";
import type { LocationQuery } from "vue-router";

/** Better Auth's client, which carries a signed MCP sign-in request through login and consent. */
export const useAuthClient = () =>
  createAuthClient({
    basePath: "/auth",
    baseURL: useRuntimeConfig().public.apiBase,
    fetchOptions: { credentials: "include" },
    plugins: [oauthProviderClient()],
  });

/** The answer Better Auth gives once an MCP sign-in can resume. */
export interface OAuthRedirect {
  redirect?: boolean;
  url?: string;
}

/** Follows the URL Better Auth returns once an MCP sign-in can resume. */
export const followOAuthRedirect = (data: OAuthRedirect | null | undefined) => {
  if (data?.redirect !== true || data.url === undefined) {
    return false;
  }

  window.location.assign(data.url);

  return true;
};

export const isOAuthSignIn = (query: LocationQuery) => query.sig !== undefined;
