const SITE_RELATIVE_HREF = /^(?:\/(?![/\\])|[?#])/u;
const WWW_PREFIX = /^www\./u;

const parsedUrl = (href: string) => {
  try {
    return new URL(href);
  } catch {
    return null;
  }
};

export const internalSitePath = (href: string, siteOrigin: string) => {
  if (SITE_RELATIVE_HREF.test(href)) {
    return href;
  }

  const url = parsedUrl(href);

  if (
    !url ||
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    url.port !== "" ||
    url.username !== "" ||
    url.hostname.replace(WWW_PREFIX, "") !== new URL(siteOrigin).hostname
  ) {
    return null;
  }

  return `${url.pathname}${url.search}${url.hash}`;
};
