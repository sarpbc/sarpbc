import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { excerptFromNewsContent, newsContentToPlainText, newsSeoDescription } from "./news-content";

void describe("news content", () => {
  void it("strips markdown to plain text", () => {
    assert.equal(newsContentToPlainText("## Hello **world**"), "Hello world");
  });

  void it("replaces player and team MDC tags with labels", () => {
    assert.equal(
      newsContentToPlainText(
        ':team{slug="team-falcons-rl" label="Team Falcons"} beat :player{slug="jstn" label="jstn"} **4-3**.',
      ),
      "Team Falcons beat jstn 4-3.",
    );
  });

  void it("drops tweet tags from excerpts", () => {
    assert.equal(
      newsContentToPlainText(
        'Comm retired.\n\n:tweet{url="https://x.com/RL_Comm/status/2095971934320071030"}\n\nHe will attend Worlds.',
      ),
      "Comm retired. He will attend Worlds.",
    );
  });

  void it("keeps hyphenated scores", () => {
    assert.equal(newsContentToPlainText("a 4-0 sweep"), "a 4-0 sweep");
  });

  void it("turns links into their visible text", () => {
    assert.equal(
      newsContentToPlainText("See [sarpbc.org](https://sarpbc.org)."),
      "See sarpbc.org.",
    );
  });

  void it("builds excerpt from content", () => {
    assert.equal(
      excerptFromNewsContent("# Title\n\nThis is a short excerpt candidate."),
      "Title This is a short excerpt candidate.",
    );
  });

  void it("truncates long excerpts with ellipsis", () => {
    assert.equal(excerptFromNewsContent("a".repeat(150)), `${"a".repeat(120)}…`);
  });

  void it("keeps a short meta description whole", () => {
    assert.equal(newsSeoDescription("**Zen** leaves Vitality."), "Zen leaves Vitality.");
  });

  void it("cuts a long meta description on a whole word, without an ellipsis", () => {
    const description = newsSeoDescription(`${"word ".repeat(30)}tail, ${"word ".repeat(10)}`);

    assert.equal(description, `${"word ".repeat(30)}tail`);
    assert.ok(description.length <= 155);
  });

  void it("prefers the meta description override and keeps its punctuation", () => {
    assert.equal(newsSeoDescription("Body", " Zen | Vitality "), "Zen | Vitality");
  });
});
