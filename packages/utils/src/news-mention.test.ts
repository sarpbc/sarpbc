import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractNewsMentionRefs } from "./news-mention";

const SITE = "https://sarpbc.org";
const STAGE_ID = "ea78c4ea-4899-495b-8add-97147af7f5d4";
const MATCH_ID = "4193926a-9e0a-4b27-886e-5adf336c9434";
const OTHER_MATCH_ID = "b43b5b40-4efc-4bc2-b7ee-1cacf0730a81";

const refs = (...contents: (string | null)[]) => extractNewsMentionRefs(contents, SITE);

void describe("extractNewsMentionRefs", () => {
  void it("reads player and team tags from every language body", () => {
    assert.deepEqual(
      refs(
        ':player{slug="zen" label="zen"} leaves :team{slug="vitality" label="Vitality"}.',
        ':player{label="Atow" slug="atow"} et :player{slug="zen" label="zen"}.',
        null,
      ),
      {
        eventSlugs: [],
        matchIds: [],
        players: ["atow", "zen"],
        teams: ["vitality"],
        tournamentIds: [],
      },
    );
  });

  void it("reads links to player, team and tournament pages, localized or absolute", () => {
    assert.deepEqual(
      refs(
        "[Zen](/player/zen), [KC](https://sarpbc.org/fr/team/karmine-corp?tab=roster) and " +
          "[the Kick-Off](https://www.sarpbc.org/tournaments/rlcs-kick-off-2027/playoffs/matches#final), " +
          '<a href="/de/tournaments/final-rush">FINAL RUSH</a>.',
      ),
      {
        eventSlugs: ["final-rush", "rlcs-kick-off-2027"],
        matchIds: [],
        players: ["zen"],
        teams: ["karmine-corp"],
        tournamentIds: [],
      },
    );
  });

  void it("keeps the id of a legacy tournament link apart from event slugs", () => {
    assert.deepEqual(refs(`[Worlds](https://sarpbc.org/tournaments/${STAGE_ID})`).tournamentIds, [
      STAGE_ID,
    ]);
  });

  void it("reads the matches and stages of match blocks", () => {
    const content = [
      `:matches{match="${MATCH_ID}"}`,
      `:matches{ids="${MATCH_ID},${OTHER_MATCH_ID}"}`,
      `:matches{tournament="${STAGE_ID}" limit="3"}`,
      `:matches{team="${STAGE_ID}"}`,
    ].join("\n\n");

    assert.deepEqual(refs(content), {
      eventSlugs: [],
      matchIds: [MATCH_ID, OTHER_MATCH_ID],
      players: [],
      teams: [],
      tournamentIds: [STAGE_ID],
    });
  });

  void it("ignores links that leave the site or name no entity page", () => {
    assert.deepEqual(
      refs(
        "[a](https://example.com/player/zen) [b](/news/zen-leaves-vitality) [c](/player) " +
          "[d](/stats/players/zen) [e](https://admin.sarpbc.org/team/vitality)",
      ),
      { eventSlugs: [], matchIds: [], players: [], teams: [], tournamentIds: [] },
    );
  });
});
