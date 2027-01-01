import tailwindcss from "@tailwindcss/vite";
import type { NuxtConfig } from "nuxt/schema";
import { SITEMAP_KINDS } from "@sarpbc/types";
import { localizedPath } from "@sarpbc/utils/entity-path";
import { CONTENT_LOCALES, UI_LOCALES } from "@sarpbc/utils/locale";
import { isNonEmptyString } from "@sarpbc/utils/text";
import {
  DEFAULT_API_BASE,
  SITE_ORIGIN,
  apiPreconnectLinks,
  newsMdcComponentMap,
  i18nOptions,
} from "@sarpbc/ui/config";

const envOr = (value: string | undefined, fallback: string) =>
  isNonEmptyString(value) ? value : fallback;

const apiBase = envOr(process.env.NUXT_PUBLIC_API_BASE, DEFAULT_API_BASE);
const adminUrl = envOr(process.env.NUXT_PUBLIC_ADMIN_URL, "https://admin.sarpbc.org");

const contentSwr = { swr: 300 } as const;

// WARNING: not `swr`, which serves an expired page at any age; a page seen days ago would show days-old data to its next visitor.
const dataCache = { cache: { maxAge: 60, swr: false } } as const;
const CACHE_MAX_BYTES = 256 * 1024 * 1024;

// WARNING: the driver keeps 1000 entries by default, whatever their size; payloads and redirects would evict pages long before the byte limit.
const CACHE_MAX_ENTRIES = 20_000;

// WARNING: `/` stays uncached: it redirects first visits by browser language, which a cached render cannot see. The other locales' homes never redirect.
const [, ...PREFIXED_LOCALES] = UI_LOCALES;

const DATA_PAGES = [
  "/countries/**",
  "/forum",
  "/forum/post/**",
  "/matches/**",
  "/news/**",
  "/on-this-day",
  "/player/**",
  "/ranking",
  "/records",
  "/results/**",
  "/staff/**",
  "/streamers",
  "/team/**",
  "/tournaments/**",
  "/transfers",
];

const buildId = Date.now().toString(36);

// WARNING: a chunk names the stylesheets of the chunks it loads, but its hash ignores those names; without the build id, a browser holding the chunk from the last deploy loads the last deploy's CSS over the new one.
const renameChunksPerBuild = () => ({
  augmentChunkHash: ({ dynamicImports }: { dynamicImports: string[] }) =>
    dynamicImports.length > 0 ? buildId : undefined,
  name: "rename-chunks-per-build",
});

const KICK_OFF_PATH = "/tournaments/rlcs-club-championship-kick-off-2027";
const KICK_OFF_PAGES = ["", "/playoffs", "/playoffs/matches", "/playoffs/stats"];

const SEASON_EVENT_SLUGS = [
  "rlcs-eu-season-8-2019",
  "rlcs-eu-season-9-2020",
  "rlcs-na-season-8-2019",
  "rlcs-na-season-9-2020",
  "rlcs-sa-season-9-2020",
];

const MOVED_PAGES = {
  "/player/zen-aidan-hui": "/player/zen",
  "/stats": "/stats/players",
  "/stats/players/zen-aidan-hui": "/stats/players/zen",
  ...Object.fromEntries(
    KICK_OFF_PAGES.map((page) => [`${KICK_OFF_PATH}-2${page}`, `${KICK_OFF_PATH}${page}`]),
  ),
  ...Object.fromEntries(
    SEASON_EVENT_SLUGS.flatMap((slug) =>
      ["", "/**"].map((page) => [
        `/tournaments/${slug.replace("season", "season-season")}${page}`,
        `/tournaments/${slug}${page}`,
      ]),
    ),
  ),
};

type RouteRules = NonNullable<NuxtConfig["routeRules"]>;

const localizedRouteRules = (rules: RouteRules) =>
  Object.fromEntries(
    Object.entries(rules).flatMap(([path, rule]) =>
      UI_LOCALES.map((locale) => [localizedPath(path, locale), rule]),
    ),
  );

// WARNING: keep in step with the pages that set `editorial` in their page meta; they canonicalise to a content locale.
const EDITORIAL_PAGES = [
  "/about",
  "/contact",
  "/cookie-policy",
  "/legal-notice",
  "/privacy-policy",
  "/terms-of-service",
];

const contentLocales: readonly string[] = CONTENT_LOCALES;

const untranslatedEditorialPaths = EDITORIAL_PAGES.flatMap((path) =>
  UI_LOCALES.flatMap((locale) =>
    contentLocales.includes(locale) ? [] : [localizedPath(path, locale)],
  ),
);

const isProduction = process.env.NODE_ENV === "production";

const posthogPublicKey = isProduction
  ? envOr(process.env.NUXT_PUBLIC_POSTHOG_PROJECT_TOKEN, "")
  : "";

const posthogHost = envOr(process.env.NUXT_PUBLIC_POSTHOG_HOST, "https://t.sarpbc.org");

const hostnameFromUrl = (base: string | undefined) => {
  if (!isNonEmptyString(base)) {
    return null;
  }

  try {
    return new URL(base).hostname;
  } catch {
    return null;
  }
};

const r2ImageHost = hostnameFromUrl(process.env.NUXT_PUBLIC_R2_PUBLIC_BASE_URL);

export default defineNuxtConfig({
  $production: {
    evlog: {
      console: false,
      sampling: {
        keep: [{ duration: 1000 }, { status: 400 }],
        rates: {
          debug: 0,
          error: 100,
          info: 5,
          warn: 50,
        },
      },
    },
    nitro: {
      esbuild: {
        options: {
          drop: ["debugger"],
          pure: ["console.debug", "console.log"],
        },
      },
    },
  },

  app: {
    head: {
      link: [
        ...apiPreconnectLinks(apiBase),
        { as: "image", href: "/sarpbc.svg", rel: "preload", type: "image/svg+xml" },
      ],
      meta: [
        {
          content:
            "As/rZfUPzrGPvYhkW3/R9+7UL0ibZLc9xIUPC7tccdziHFHxD8Yk6Qy3kBgDLEwancEUG4/PYaMinaOetM4auAUAAABKeyJvcmlnaW4iOiJodHRwczovL3NhcnBiYy5vcmc6NDQzIiwiZmVhdHVyZSI6IldlYk1DUCIsImV4cGlyeSI6MTgwNjM2NDgwMH0=",
          "http-equiv": "origin-trial",
        },
      ],
    },
  },

  colorMode: {
    classSuffix: "",
    disableTransition: true,
  },

  compatibilityDate: "2026-07-01",

  content: {
    experimental: {
      sqliteConnector: "native",
    },
  },

  css: ["~/assets/css/main.css"],

  devServer: {
    host: "localhost",
  },

  devtools: { enabled: false },

  evlog: {
    env: {
      service: "sarpbc-front",
    },
  },

  experimental: {
    // WARNING: `true` leaves the data out of a cached page's HTML, so each first visit renders the page twice, once more for `_payload.json`.
    payloadExtraction: "client",
    // WARNING: the server builds its route matcher once at startup, so no code may add routes at runtime.
    staticRoutes: true,
    viewTransition: true,
    webmcp: true,
    writeEarlyHints: false,
  },

  fonts: {
    defaults: {
      weights: [400, 500, 600, 700],
    },
  },

  i18n: i18nOptions(UI_LOCALES),

  icon: {
    clientBundle: {
      icons: [
        "fluent:text-align-justify-24-regular",
        "fluent:dismiss-24-regular",
        "fluent:eye-24-regular",
        "fluent:eye-off-24-regular",
        "fluent:trophy-24-regular",
        "fluent:weather-moon-24-regular",
        "fluent:weather-sunny-24-regular",
        "ri:twitter-x-fill",
      ],
      scan: true,
      sizeLimitKb: 512,
    },
    cssLayer: "base",
  },

  image: {
    domains: [
      "cdn.pandascore.co",
      "imagedelivery.net",
      ...(isNonEmptyString(r2ImageHost) ? [r2ImageHost] : []),
    ],
  },

  imports: {
    dirs: ["composables/**"],
  },

  mdc: {
    components: { map: newsMdcComponentMap("NewsMatchBlock") },
  },

  modules: [
    "@sarpbc/composables",
    "@sarpbc/ui",
    "evlog/nuxt",
    "@nuxtjs/i18n",
    "@nuxt/icon",
    "@nuxt/fonts",
    "@nuxtjs/color-mode",
    "@nuxt/content",
    "@nuxt/image",
    "@nuxtjs/sitemap",
  ],

  nitro: {
    compressPublicAssets: {
      brotli: true,
      gzip: true,
    },
    preset: "node-server",
    storage: {
      cache: { driver: "lru-cache", max: CACHE_MAX_ENTRIES, maxSize: CACHE_MAX_BYTES },
    },
  },

  routeRules: {
    // WARNING: the prerendered messages URL carries a hash of every locale file, so a translation change gets a new URL.
    "/_i18n/**": { headers: { "cache-control": "public, max-age=31536000, immutable" } },
    ...localizedRouteRules(Object.fromEntries(DATA_PAGES.map((path) => [path, dataCache]))),
    ...Object.fromEntries(PREFIXED_LOCALES.map((locale) => [`/${locale}`, dataCache])),
    ...localizedRouteRules({
      "/about": { appLayout: "marketing", ...contentSwr },
      "/brand": { appLayout: "marketing", ...contentSwr },
      "/contact": { appLayout: "marketing", ...contentSwr },
      "/cookie-policy": { appLayout: "marketing", ...contentSwr },
      "/game/career": { appLayout: "career" },
      "/game/career/**": { appLayout: "career" },
      "/legal-notice": { appLayout: "marketing", ...contentSwr },
      "/login": { appLayout: "login" },
      "/privacy-policy": { appLayout: "marketing", ...contentSwr },
      "/register": { appLayout: "login" },
      "/stats/**": dataCache,
      "/stats/players": { appLayout: "wide", ...dataCache },
      "/terms-of-service": { appLayout: "marketing", ...contentSwr },
    }),
    ...Object.fromEntries(
      Object.entries(MOVED_PAGES).flatMap(([from, to]) =>
        UI_LOCALES.map((locale) => [
          localizedPath(from, locale),
          { redirect: { statusCode: 301, to: localizedPath(to, locale) } },
        ]),
      ),
    ),
  },

  runtimeConfig: {
    apiBaseServer: "",
    apiInternalToken: "",
    indexnowKey: "",
    public: {
      adminUrl,
      apiBase,
      posthog: {
        host: posthogHost,
        publicKey: posthogPublicKey,
      },
    },
  },

  site: {
    url: SITE_ORIGIN,
  },

  sitemap: {
    credits: false,
    sitemaps: {
      pages: {
        exclude: [
          "/login",
          "/register",
          "/profile",
          "/forum/new",
          "/player/compare",
          ...untranslatedEditorialPaths,
        ],
        includeAppSources: true,
      },
      ...Object.fromEntries(
        SITEMAP_KINDS.map((kind) => [
          kind,
          { chunks: true, sources: [`/api/__sitemap__/${kind}`] },
        ]),
      ),
    },
    xsl: false,
  },

  vite: {
    define: {
      __VUE_PROD_DEVTOOLS__: false,
    },
    optimizeDeps: {
      include: [
        "@internationalized/date",
        "@vueuse/core",
        "zod",
        // WARNING: MDC's own include list starts at `@nuxtjs/mdc`, which pnpm does not expose to this app, so these CommonJS deps would ship unbundled and fail with "does not provide an export named 'default'".
        "@nuxt/content > @nuxtjs/mdc > debug",
        "@nuxt/content > @nuxtjs/mdc > unified > extend",
      ],
    },
    plugins: [tailwindcss(), renameChunksPerBuild()],
    server: {
      watch: {
        interval: 1000,
        usePolling:
          process.env.CHOKIDAR_USEPOLLING === "true" || process.env.CHOKIDAR_USEPOLLING === "1",
      },
    },
  },
});
