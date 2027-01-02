import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { createAuthClient } from "better-auth/vue";
import type { LocationQuery } from "vue-router";

export const useAuthClient = () =>
  createAuthClient({
    basePath: "/auth",
    baseURL: useRuntimeConfig().public.apiBase,
    fetchOptions: { credentials: "include" },
    plugins: [oauthProviderClient()],
  });

export interface OAuthRedirect {
  redirect?: boolean;
  url?: string;
}

export const followOAuthRedirect = (data: OAuthRedirect | null | undefined) => {
  if (data?.redirect !== true || data.url === undefined) {
    return false;
  }

  window.location.assign(data.url);

  return true;
};

export const isOAuthSignIn = (query: LocationQuery) => query.sig !== undefined;
