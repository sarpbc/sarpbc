import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { internalSitePath } from "./site-link";

const SITE = "https://sarpbc.org";

void describe("internalSitePath", () => {
  void it("keeps a relative link as written", () => {
    assert.equal(internalSitePath("/player/zen", SITE), "/player/zen");
    assert.equal(
      internalSitePath("/fr/team/vitality?tab=roster#staff", SITE),
      "/fr/team/vitality?tab=roster#staff",
    );
    assert.equal(internalSitePath("#sources", SITE), "#sources");
    assert.equal(internalSitePath("?page=2", SITE), "?page=2");
  });

  void it("turns an absolute link to the site into its path", () => {
    assert.equal(
      internalSitePath("https://sarpbc.org/news/zen-leaves-vitality", SITE),
      "/news/zen-leaves-vitality",
    );
    assert.equal(internalSitePath("https://www.sarpbc.org/player/zen", SITE), "/player/zen");
    assert.equal(internalSitePath("http://sarpbc.org/team/vitality", SITE), "/team/vitality");
    assert.equal(internalSitePath("HTTPS://SARPBC.ORG/ranking", SITE), "/ranking");
    assert.equal(internalSitePath("https://sarpbc.org", SITE), "/");
  });

  void it("keeps the query and the hash of an absolute link", () => {
    assert.equal(
      internalSitePath("https://sarpbc.org/fr/matches/12/a-vs-b?game=2#stats", SITE),
      "/fr/matches/12/a-vs-b?game=2#stats",
    );
  });

  void it("returns null for a link that leaves the site", () => {
    for (const href of [
      "https://x.com/sarpbc",
      "https://admin.sarpbc.org/news",
      "https://api.sarpbc.org/news",
      "https://sarpbc.org.example.com/player/zen",
      "https://notsarpbc.org/player/zen",
      "https://sarpbc.org@example.com/player/zen",
      "https://sarpbc.org:8443/player/zen",
      "//example.com/player/zen",
      "/\\example.com",
      "mailto:contact@sarpbc.org",
      "player/zen",
      "",
    ]) {
      assert.equal(internalSitePath(href, SITE), null, href);
    }
  });
});
