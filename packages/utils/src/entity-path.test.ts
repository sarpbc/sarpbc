import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  localizedPath,
  newsIndexPath,
  newsPath,
  playerPath,
  stageMatchesPath,
  teamPath,
  unlocalizedPath,
} from "./entity-path";

void describe("entity paths", () => {
  void it("builds profile and news paths from slugs", () => {
    assert.equal(playerPath("zen"), "/player/zen");
    assert.equal(teamPath("vitality"), "/team/vitality");
    assert.equal(newsPath("rlcs-finals"), "/news/rlcs-finals");
  });

  void it("gives every page of the news index after the first its own path", () => {
    assert.equal(newsIndexPath(1), "/news");
    assert.equal(newsIndexPath(2), "/news/page/2");
  });

  void it("appends the matches tab to the stage path", () => {
    assert.equal(
      stageMatchesPath("rlcs-2026", "playoffs"),
      "/tournaments/rlcs-2026/playoffs/matches",
    );
  });

  void it("prefixes every locale except the default one", () => {
    assert.equal(localizedPath("/news/a", "en"), "/news/a");
    assert.equal(localizedPath("/news/a", "fr"), "/fr/news/a");
    assert.equal(localizedPath("/news/a", "pt"), "/pt/news/a");
    assert.equal(localizedPath("/", "de"), "/de");
    assert.equal(localizedPath("/", "en"), "/");
  });

  void it("strips a locale prefix only when it is a whole segment", () => {
    assert.equal(unlocalizedPath("/es/news/a"), "/news/a");
    assert.equal(unlocalizedPath("/pt"), "/");
    assert.equal(unlocalizedPath("/fr/"), "/");
    assert.equal(unlocalizedPath("/news/a"), "/news/a");
    assert.equal(unlocalizedPath("/details"), "/details");
    assert.equal(unlocalizedPath("/en/news"), "/en/news");
  });
});
