import { canonicalImageContentType, IMAGE_CONTENT_TYPES } from "@sarpbc/utils";
import type { ImageUploadTarget } from "@sarpbc/utils";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";

export const IMAGE_PREFIXES = {
  news: "news/covers",
  tournament: "tournaments/images",
} as const satisfies Record<ImageUploadTarget, string>;

export const imageContentType = (value: string) => {
  const canonical = canonicalImageContentType(value);
  const supported = IMAGE_CONTENT_TYPES.find((type) => type === canonical);

  if (!supported) {
    throw new InvalidInputError(
      "Image must be JPEG, PNG, WebP, or GIF. Choose a supported file type.",
    );
  }

  return supported;
};
