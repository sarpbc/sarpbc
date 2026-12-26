import type { H3Event } from "h3";
import { htmlToMarkdown } from "@mdream/js";
import { shouldServeMarkdown } from "@mdream/js/negotiate";
import { extractionPlugin, filterPlugin } from "@mdream/js/plugins";
import {
  htmlPathFromMarkdownPath,
  isMarkdownEligibleHtmlPath,
  isMarkdownPagePath,
  markdownPathFromHtmlPath,
} from "~/utils/markdown-path";
import { SITE_ORIGIN } from "@sarpbc/ui/config";
import { isNonEmptyString } from "@sarpbc/utils";

const INTERNAL_HEADER = "x-sarpbc-markdown-internal";
const LLMS_TXT_LINK = `<${SITE_ORIGIN}/llms.txt>; rel="describedby"`;
const FRONTMATTER_FIELDS = ["title", "description", "canonical"] as const;

type FrontmatterField = (typeof FRONTMATTER_FIELDS)[number];

const formatFrontmatter = (frontmatter: Partial<Record<FrontmatterField, string>>) => {
  const lines = FRONTMATTER_FIELDS.flatMap((field) => {
    const value = frontmatter[field];

    return value === undefined ? [] : [`${field}: ${JSON.stringify(value)}`];
  });

  return lines.length === 0 ? "" : `---\n${lines.join("\n")}\n---\n\n`;
};

const sendMarkdown = async (event: H3Event, htmlPath: string, search: string) => {
  const response = await useNitroApp().localFetch(`${htmlPath}${search}`, {
    headers: {
      [INTERNAL_HEADER]: "1",
      accept: "text/html",
      "accept-language": getHeader(event, "accept-language") ?? "",
      cookie: getHeader(event, "cookie") ?? "",
      "sec-fetch-dest": "document",
    },
    method: "GET",
  });

  setHeader(event, "vary", "Accept, Sec-Fetch-Dest");

  const location = response.headers.get("location");

  if (response.status >= 300 && response.status < 400 && isNonEmptyString(location)) {
    const target = new URL(location, getRequestURL(event).origin);

    await sendRedirect(
      event,
      `${markdownPathFromHtmlPath(target.pathname)}${target.search}`,
      response.status,
    );

    return;
  }

  setHeader(event, "content-type", "text/markdown; charset=utf-8");
  setHeader(event, "x-robots-tag", "noindex");

  const contentType = response.headers.get("content-type") ?? "";

  if (!contentType.includes("text/html")) {
    setResponseStatus(event, response.status || 404);

    await send(event, "Page not found.\n");

    return;
  }

  const html = await response.text();
  setResponseStatus(event, response.status);

  const frontmatter: Partial<Record<FrontmatterField, string>> = {};

  const keepFirst = (field: FrontmatterField, value: string | undefined) => {
    if (frontmatter[field] === undefined && isNonEmptyString(value)) {
      frontmatter[field] = value.trim();
    }
  };

  const body = htmlToMarkdown(html, {
    origin: getRequestURL(event).origin,
    plugins: [
      extractionPlugin({
        'link[rel="canonical"]': (element) => {
          keepFirst("canonical", element.attributes.href);
        },
        'meta[name="description"]': (element) => {
          keepFirst("description", element.attributes.content);
        },
        title: (element) => {
          keepFirst("title", element.textContent);
        },
      }),
      filterPlugin({
        exclude: [
          "header",
          "footer",
          "aside",
          "form",
          "script",
          "style",
          "noscript",
          "[data-markdown-exclude]",
        ],
      }),
    ],
  });

  await send(event, `${formatFrontmatter(frontmatter)}${body}`);
};

export default defineEventHandler(async (event) => {
  if (event.method !== "GET" && event.method !== "HEAD") {
    return;
  }

  if (isNonEmptyString(getHeader(event, INTERNAL_HEADER))) {
    return;
  }

  const url = getRequestURL(event);
  const { pathname } = url;

  if (pathname.startsWith("/.well-known/")) {
    return;
  }

  if (isMarkdownPagePath(pathname)) {
    const htmlPath = htmlPathFromMarkdownPath(pathname);

    if (!isMarkdownEligibleHtmlPath(htmlPath)) {
      return;
    }

    await sendMarkdown(event, htmlPath, url.search);

    return;
  }

  if (!isMarkdownEligibleHtmlPath(pathname)) {
    return;
  }

  if (shouldServeMarkdown(getHeader(event, "accept"), getHeader(event, "sec-fetch-dest"))) {
    setHeader(event, "cache-control", "private, no-store");

    await sendMarkdown(event, pathname, url.search);

    return;
  }

  setHeader(event, "vary", "Accept, Sec-Fetch-Dest");
  setHeader(event, "link", LLMS_TXT_LINK);
});
