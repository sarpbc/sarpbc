import { defineSitemapEventHandler } from "#sitemap/server";
import type { SitemapEntry, SitemapKind } from "@sarpbc/types";
import { CONTENT_LOCALES, isNonEmptyString, localizedPath } from "@sarpbc/utils";
import { serverApiFetch } from "../../utils/api";

const EDITORIAL_KIND: SitemapKind = "news";

const editorialAlternatives = (path: string) => [
  ...CONTENT_LOCALES.map((locale) => ({ href: localizedPath(path, locale), hreflang: locale })),
  { href: path, hreflang: "x-default" },
];

export default defineSitemapEventHandler(async (event) => {
  const kind = getRouterParam(event, "kind");
  const entries = await serverApiFetch<SitemapEntry[]>(`/sitemap/${kind}`);

  const named = entries.map(({ path, lastmod }) => ({
    _sitemap: kind,
    lastmod: isNonEmptyString(lastmod) ? lastmod : undefined,
    path,
  }));

  if (kind === EDITORIAL_KIND) {
    return named.flatMap(({ path, ...entry }) =>
      CONTENT_LOCALES.map((locale) => ({
        ...entry,
        alternatives: editorialAlternatives(path),
        loc: localizedPath(path, locale),
      })),
    );
  }

  return named.map(({ path, ...entry }) => ({ ...entry, _i18nTransform: true, loc: path }));
});
