const LINK_TAG = /<link\b[^>]*>/giu;
const STYLESHEET = /\brel=["']?stylesheet\b/iu;
const NON_BLOCKING = /\s(?:disabled|media)\b/iu;
const HREF = /\shref=["']?(?<href>\/[^"'\s>]+\.css)/iu;
const UNSAFE_INLINE = /url\(|@import|<\/style/iu;

export default defineNitroPlugin((nitroApp) => {
  if (import.meta.dev) {
    return;
  }

  const inlined = new Map<string, Promise<string | null>>();

  const readStylesheet = async (href: string) => {
    const response = await nitroApp.localFetch(href, {}).catch(() => null);

    if (response?.ok !== true) {
      inlined.delete(href);

      return null;
    }

    const css = await response.text();

    return UNSAFE_INLINE.test(css) ? null : css;
  };

  const inlineLink = async (tag: string) => {
    const href = HREF.exec(tag)?.groups?.href;

    if (!STYLESHEET.test(tag) || NON_BLOCKING.test(tag) || href === undefined) {
      return tag;
    }

    const pending = inlined.get(href) ?? readStylesheet(href);
    inlined.set(href, pending);
    const css = await pending;

    return css === null
      ? tag
      : `<style>${css}</style><link rel="stylesheet" href="${href}" disabled>`;
  };

  const inlineChunk = async (chunk: string) => {
    const tags = await Promise.all((chunk.match(LINK_TAG) ?? []).map(inlineLink));

    return chunk.replaceAll(LINK_TAG, () => tags.shift() ?? "");
  };

  nitroApp.hooks.hook("render:html", async (html) => {
    html.head = await Promise.all(html.head.map(inlineChunk));
  });
});
