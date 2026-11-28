import { UI_LOCALES, localizedPath, unlocalizedPath } from "@sarpbc/utils";

const SKIP_PREFIXES = ["/_nuxt", "/__nuxt", "/og/", "/_ipx", "/_icon"];

const STATIC_EXTENSIONS = new Set([
  "css",
  "gif",
  "ico",
  "jpg",
  "jpeg",
  "js",
  "json",
  "map",
  "mjs",
  "png",
  "svg",
  "txt",
  "webp",
  "woff",
  "woff2",
  "xml",
]);

const lastSegment = (pathname: string) => {
  const trimmed = pathname.replace(/\/+$/u, "");
  const slash = trimmed.lastIndexOf("/");

  return slash === -1 ? trimmed : trimmed.slice(slash + 1);
};

const isInternalOrAssetPath = (pathname: string) => {
  if (SKIP_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix))) {
    return true;
  }

  const segment = lastSegment(pathname);
  const dot = segment.lastIndexOf(".");

  if (dot <= 0) {
    return false;
  }

  const ext = segment.slice(dot + 1).toLowerCase();

  return STATIC_EXTENSIONS.has(ext);
};

const PRIVATE_HTML_PATHS = new Set(
  ["/login", "/register", "/profile"].flatMap((path) =>
    UI_LOCALES.map((locale) => localizedPath(path, locale)),
  ),
);

export const isMarkdownPagePath = (pathname: string) => {
  if (!pathname.endsWith(".md")) {
    return false;
  }

  return !isInternalOrAssetPath(pathname.replace(/\.md$/u, ""));
};

export const isMarkdownEligibleHtmlPath = (pathname: string) => {
  if (isInternalOrAssetPath(pathname) || pathname.endsWith(".md")) {
    return false;
  }

  const normalized = pathname.replace(/\/+$/u, "") || "/";

  return !PRIVATE_HTML_PATHS.has(normalized);
};

export const htmlPathFromMarkdownPath = (pathname: string) => {
  const withoutMd = pathname.endsWith(".md") ? pathname.slice(0, -3) : pathname;

  if (withoutMd === "/index" || withoutMd === "") {
    return "/";
  }

  const home = withoutMd.replace(/\/index$/u, "");

  if (home !== withoutMd && unlocalizedPath(home) === "/") {
    return home;
  }

  return withoutMd || "/";
};

export const markdownPathFromHtmlPath = (pathname: string) => {
  const normalized = pathname.replace(/\/+$/u, "") || "/";

  if (normalized === "/") {
    return "/index.md";
  }

  if (unlocalizedPath(normalized) === "/") {
    return `${normalized}/index.md`;
  }

  return `${normalized}.md`;
};
