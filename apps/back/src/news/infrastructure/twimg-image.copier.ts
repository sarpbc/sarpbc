import { canonicalImageContentType, MAX_IMAGE_BYTES } from "@sarpbc/utils";
import { ApplicationError } from "../../common/domain/errors/application-error";
import { IntegrationError } from "../../common/domain/errors/integration-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import type { ObjectStorage } from "../../storage/application/ports/object-storage";
import type { TweetImageCopier } from "../application/tweet-embed.service";

const FETCH_TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 2;

const KEY_PREFIX = "news/tweets";

const TWIMG_EXTENSIONS = new Map([
  ["image/avif", "avif"],
  ["image/gif", "gif"],
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

const isTweetImageUrl = (url: URL) =>
  url.protocol === "https:" &&
  url.hostname === "pbs.twimg.com" &&
  url.port === "" &&
  url.username === "" &&
  url.password === "";

const unavailable = () =>
  new IntegrationError("Could not load this image from X. Try again in a moment.");

const twimgUrl = (input: string, base?: string) => {
  let url: URL;

  try {
    url = new URL(input, base);
  } catch {
    return null;
  }

  if (!isTweetImageUrl(url)) {
    return null;
  }

  // WARNING: a literal host prefix keeps every request on pbs.twimg.com, whatever path the input carries.
  return `https://pbs.twimg.com/${url.pathname.slice(1)}${url.search}`;
};

const readImage = async (response: Response) => {
  if (response.status === 404 || response.status === 410) {
    await response.body?.cancel();
    throw new NotFoundError("This image is no longer available on X.");
  }

  const contentType = canonicalImageContentType(response.headers.get("content-type") ?? "");

  if (
    !response.ok ||
    !response.body ||
    !TWIMG_EXTENSIONS.has(contentType) ||
    Number(response.headers.get("content-length")) > MAX_IMAGE_BYTES
  ) {
    await response.body?.cancel();
    throw unavailable();
  }

  const chunks: Uint8Array[] = [];
  let size = 0;

  for await (const chunk of response.body) {
    const value: unknown = chunk;

    if (!(value instanceof Uint8Array)) {
      throw unavailable();
    }

    size += value.byteLength;

    if (size > MAX_IMAGE_BYTES) {
      throw unavailable();
    }

    chunks.push(value);
  }

  return { body: Buffer.concat(chunks), contentType };
};

const fetchImage = async (target: string | null, redirects: number, signal: AbortSignal) => {
  if (target === null || target === "") {
    throw unavailable();
  }

  const response = await fetch(target, {
    headers: { Accept: "image/*" },
    redirect: "manual",
    signal,
  });

  if (response.status < 300 || response.status >= 400) {
    return await readImage(response);
  }

  await response.body?.cancel();
  const location = response.headers.get("location");

  if (location === null || location === "" || redirects >= MAX_REDIRECTS) {
    throw unavailable();
  }

  return await fetchImage(twimgUrl(location, target), redirects + 1, signal);
};

export class TwimgImageCopier implements TweetImageCopier {
  constructor(private readonly storage: Pick<ObjectStorage, "putObject">) {}

  async copy(url: string, name: string) {
    let image: Awaited<ReturnType<typeof readImage>>;

    try {
      image = await fetchImage(twimgUrl(url), 0, AbortSignal.timeout(FETCH_TIMEOUT_MS));
    } catch (error) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      throw unavailable();
    }

    const extension = TWIMG_EXTENSIONS.get(image.contentType) ?? "jpg";

    const { publicUrl } = await this.storage.putObject(
      `${KEY_PREFIX}/${name}.${extension}`,
      image.body,
      image.contentType,
    );

    return publicUrl;
  }
}
