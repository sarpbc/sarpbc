import {
  INTERNAL_API_HEADER,
  INTERNAL_CLIENT_HEADER,
  isNonEmptyString,
  resolveApiBase,
} from "@sarpbc/utils";
import type {
  NuxtRequestEvent,
  useRequestEvent as NuxtUseRequestEvent,
  useRuntimeConfig as NuxtUseRuntimeConfig,
} from "nuxt/app";

declare module "nuxt/schema" {
  interface RuntimeConfig {
    apiBaseServer: string;
    apiInternalToken: string;
  }

  interface PublicRuntimeConfig {
    apiBase: string;
  }
}

declare const useRuntimeConfig: typeof NuxtUseRuntimeConfig;
declare const useRequestEvent: typeof NuxtUseRequestEvent;

interface ServerRequest {
  node: {
    req: {
      headers: Record<string, string | string[] | undefined>;
      socket?: { remoteAddress?: string | null };
    };
  };
}

const hasNodeRequest = (event: NuxtRequestEvent): event is NuxtRequestEvent & ServerRequest =>
  "node" in event;

const apiBase = function apiBase() {
  const config = useRuntimeConfig();

  // WARNING: apiBaseServer is a private key; reading it in the browser logs a Nuxt warning.
  const serverBase = import.meta.server ? config.apiBaseServer : undefined;

  return resolveApiBase(config.public.apiBase, serverBase, import.meta.server);
};

export const createApiClient = () =>
  $fetch.create({
    baseURL: apiBase(),
    credentials: "include",
    async onRequest({ options }) {
      if (!import.meta.server) {
        return;
      }

      const headers = new Headers(options.headers);
      let event: ServerRequest | undefined;

      try {
        // WARNING: useRequestEvent throws when the Nuxt context is lost after an await; the request then goes out without the visitor cookie.
        const requestEvent = useRequestEvent();
        event =
          requestEvent !== undefined && hasNodeRequest(requestEvent) ? requestEvent : undefined;
      } catch {
        event = undefined;
      }

      const cookie = event?.node.req.headers.cookie;

      if (!Array.isArray(cookie) && isNonEmptyString(cookie)) {
        headers.set("cookie", cookie);
      }

      const config = useRuntimeConfig();
      const token = config.apiInternalToken.trim();
      const serverBase = config.apiBaseServer.trim();

      if (isNonEmptyString(token) && isNonEmptyString(serverBase)) {
        headers.set(INTERNAL_API_HEADER, token);

        if (event !== undefined) {
          const { visitorAddressFromProxy } = await import("@sarpbc/utils/client-address");

          const visitor = visitorAddressFromProxy({
            connectingIp: event.node.req.headers["cf-connecting-ip"],
            forwardedFor: event.node.req.headers["x-forwarded-for"],
            socketAddress: event.node.req.socket?.remoteAddress,
          });

          if (isNonEmptyString(visitor)) {
            headers.set(INTERNAL_CLIENT_HEADER, visitor);
          }
        }
      }

      options.headers = headers;
    },
  });

export const apiFetch = async <T>(url: string, opts: Parameters<typeof $fetch>[1] = {}) =>
  await createApiClient()<T, string>(url, opts);
