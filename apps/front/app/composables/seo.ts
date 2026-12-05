import type { MaybeRefOrGetter } from "vue";
import { contentLocale, localizedPath, uiLocale, unlocalizedPath } from "@sarpbc/utils";
import { markdownPathFromHtmlPath } from "~/utils/markdown-path";
import { resolveSiteUrl } from "~/utils/site-url";
import { SITE_ORIGIN } from "@sarpbc/ui/config";

const DEFAULT_TITLE = "Rocket League news & data | sarpbc.org";

const DEFAULT_DESCRIPTION =
  "Follow Rocket League esports on sarpbc.org: live RLCS schedules, match results, team and player pages, pick'ems, Air Riddle, and a bilingual community forum.";

const DEFAULT_SITE_NAME = "sarpbc.org";
const DEFAULT_IMAGE_PATH = "/og-image.jpg";
const OG_IMAGE_WIDTH = 1200;
const OG_IMAGE_HEIGHT = 630;

type OgImageMime = "image/jpeg" | "image/png" | "image/webp" | "image/gif" | "image/avif";

interface PageSeoMeta {
  ogSiteName: string;
  ogImage: string;
  ogImageWidth: number;
  ogImageHeight: number;
  ogImageType?: OgImageMime;
  ogType: "website";
  twitterCard: "summary" | "summary_large_image";
  twitterImage: string;
  robots: "noindex, nofollow" | "noindex, follow" | "index, follow";
}

const resolveImageUrl = (image?: string | null) =>
  resolveSiteUrl(image) ?? `${SITE_ORIGIN}${DEFAULT_IMAGE_PATH}`;

const IMAGE_TYPE_BY_SUFFIX = [
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".gif", "image/gif"],
  [".avif", "image/avif"],
] as const satisfies readonly (readonly [string, OgImageMime])[];

const resolveImageType = (imageUrl: string) => {
  const path = imageUrl.split("?")[0]?.toLowerCase() ?? "";

  return IMAGE_TYPE_BY_SUFFIX.find(([suffix]) => path.endsWith(suffix))?.[1];
};

export const useSarpbcSeo = () => {
  const { locale, locales } = useI18n();
  const route = useRoute();

  const hasOwnVersion = (code: string) =>
    route.meta.editorial !== true || contentLocale(code) === uiLocale(code);

  // WARNING: an editorial page in a locale without its own version shows the English body, so English is its canonical.
  const getCanonicalUrl = () => {
    const path = hasOwnVersion(locale.value) ? route.path : unlocalizedPath(route.path);
    const isLocaleHome = unlocalizedPath(path) === "/" && !path.endsWith("/");

    return `${SITE_ORIGIN}${isLocaleHome ? `${path}/` : path}`;
  };

  const setPageSeo = (opts?: {
    title?: MaybeRefOrGetter<string | undefined>;
    description?: MaybeRefOrGetter<string | undefined>;
    image?: string | null;
    noIndex?: boolean;
    indexable?: MaybeRefOrGetter<boolean>;
    twitterCard?: "summary" | "summary_large_image";
  }) => {
    const title = () => toValue(opts?.title) ?? DEFAULT_TITLE;
    const description = () => toValue(opts?.description) ?? DEFAULT_DESCRIPTION;
    const image = resolveImageUrl(opts?.image);
    const imageType = resolveImageType(image);
    const noIndex = opts?.noIndex ?? false;
    const twitterCard = opts?.twitterCard ?? "summary_large_image";

    useHead(() => {
      const cleanPath = unlocalizedPath(route.path);

      const alternateLinks = locales.value.flatMap((loc) =>
        hasOwnVersion(loc.code)
          ? [
              {
                href: `${SITE_ORIGIN}${localizedPath(cleanPath, uiLocale(loc.code))}`,
                hreflang: loc.language,
                rel: "alternate" as const,
              },
            ]
          : [],
      );

      alternateLinks.push({
        href: `${SITE_ORIGIN}${cleanPath}`,
        hreflang: "x-default",
        rel: "alternate" as const,
      });

      const pageLinks: (
        | { rel: "canonical"; href: string }
        | { rel: "alternate"; href: string; hreflang?: string; type?: string }
      )[] = [{ href: getCanonicalUrl(), rel: "canonical" }, ...alternateLinks];

      if (!noIndex) {
        pageLinks.push({
          href: `${SITE_ORIGIN}${markdownPathFromHtmlPath(route.path)}`,
          rel: "alternate",
          type: "text/markdown",
        });
      }

      return { link: pageLinks };
    });

    const seoMeta: PageSeoMeta = {
      ogImage: image,
      ogImageHeight: OG_IMAGE_HEIGHT,
      ogImageWidth: OG_IMAGE_WIDTH,
      ogSiteName: DEFAULT_SITE_NAME,
      ogType: "website",
      robots: noIndex ? "noindex, nofollow" : "index, follow",
      twitterCard,
      twitterImage: image,
    };

    if (imageType) {
      seoMeta.ogImageType = imageType;
    }

    // WARNING: a query string only selects a tab, page or filter of the canonical path, so its URL stays out of the index while its links are still followed.
    const robots = () =>
      !noIndex && (Object.keys(route.query).length > 0 || toValue(opts?.indexable) === false)
        ? "noindex, follow"
        : seoMeta.robots;

    useSeoMeta({
      ...seoMeta,
      description,
      ogDescription: description,
      ogTitle: title,
      ogUrl: getCanonicalUrl,
      robots,
      title,
    });
  };

  return {
    getCanonicalUrl,
    setPageSeo,
  };
};
