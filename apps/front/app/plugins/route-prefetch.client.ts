import type { RouteLocationResolved } from "vue-router";

const HOVER_INTENT_MS = 50;

const internalAnchor = (target: EventTarget | null) => {
  const anchor = target instanceof Element ? target.closest("a[href]") : null;

  if (
    !(anchor instanceof HTMLAnchorElement) ||
    anchor.origin !== window.location.origin ||
    anchor.target === "_blank" ||
    anchor.hasAttribute("download")
  ) {
    return null;
  }

  return anchor;
};

const prefetchStageMatches = async (segments: string[]) => {
  const resolved = await tournamentPathData.prefetch(segments);

  if (resolved?.kind === "stage") {
    await tournamentMatchesData.prefetch(resolved.tournament.id);
  }
};

const param = (route: RouteLocationResolved, name: string) => String(route.params[name]);

const stageSegments = (route: RouteLocationResolved) => [
  param(route, "event"),
  param(route, "stage"),
];

const PREFETCHERS = new Map<
  string,
  (route: RouteLocationResolved, locale: string) => Promise<void>
>([
  [
    "news-slug",
    async (route, locale) => {
      await newsArticleData.prefetch(param(route, "slug"), locale);
    },
  ],
  [
    "matches-ref-slug",
    async (route) => {
      await matchDetailData.prefetch(param(route, "ref"));
    },
  ],
  [
    "tournaments-event",
    async (route) => {
      await tournamentPathData.prefetch([param(route, "event")]);
    },
  ],
  [
    "tournaments-event-stage",
    async (route) => {
      await tournamentPathData.prefetch(stageSegments(route));
    },
  ],
  [
    "tournaments-event-stage-stats",
    async (route) => {
      await tournamentPathData.prefetch(stageSegments(route));
    },
  ],
  [
    "tournaments-event-stage-matches",
    async (route) => {
      await prefetchStageMatches(stageSegments(route));
    },
  ],
]);

/** Prefetches article, match and tournament pages, data and code, as soon as a link is hovered, touched or focused. */
export default defineNuxtPlugin(() => {
  const router = useRouter();
  const { locale } = useNuxtApp().$i18n;
  const routeBaseName = useRouteBaseName();
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;

  const prefetch = (anchor: HTMLAnchorElement) => {
    const path = `${anchor.pathname}${anchor.search}`;
    const route = router.resolve(path);
    const prefetcher = PREFETCHERS.get(String(routeBaseName(route)));

    if (!prefetcher || path === router.currentRoute.value.fullPath) {
      return;
    }

    void preloadRouteComponents(path);
    void prefetcher(route, locale.value);
  };

  const onPointerOver = (event: PointerEvent) => {
    clearTimeout(hoverTimer);
    const anchor = internalAnchor(event.target);

    if (anchor && event.pointerType === "mouse") {
      hoverTimer = setTimeout(() => {
        prefetch(anchor);
      }, HOVER_INTENT_MS);
    }
  };

  const onIntent = (event: Event) => {
    const anchor = internalAnchor(event.target);

    if (anchor) {
      prefetch(anchor);
    }
  };

  document.addEventListener("pointerover", onPointerOver, { passive: true });
  document.addEventListener("pointerdown", onIntent, { passive: true });
  document.addEventListener("focusin", onIntent, { passive: true });
});
