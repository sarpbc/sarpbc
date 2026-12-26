import { describe, expect, it } from "vitest";
import { NewsIndexNow } from "./news-indexnow";

const recordingIndexNow = () => {
  const submissions: { paths: readonly string[]; locales: readonly string[] }[] = [];

  return {
    submissions,
    submit: async (paths: readonly string[], locales: readonly string[]) => {
      submissions.push({ locales, paths });

      return true;
    },
  };
};

describe(NewsIndexNow, () => {
  it("submits the home page and each article in the editorial locales", async () => {
    const indexNow = recordingIndexNow();

    await new NewsIndexNow(indexNow).submitNewsSlugs(["rlcs-final", "été 2027"]);

    expect(indexNow.submissions).toStrictEqual([
      {
        locales: ["en", "fr"],
        paths: ["/", "/news/rlcs-final", "/news/%C3%A9t%C3%A9%202027"],
      },
    ]);
  });

  it("submits nothing without an article", async () => {
    const indexNow = recordingIndexNow();

    await new NewsIndexNow(indexNow).submitNewsSlugs([]);

    expect(indexNow.submissions).toStrictEqual([]);
  });
});
