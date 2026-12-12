import { useI18n } from "vue-i18n";

import type { Clip, ClipMoment } from "./api.ts";
import { headlineOf, queueOf } from "./clip.ts";
import type { PlayKind } from "./clip.ts";

const HASHTAGS = "#RocketLeague #RocketLeagueClips #sarpbc";

/** The translated wording of a clip, shared by the library, the editor and the exported banner. */
export const useClipLabels = () => {
  const { n, t } = useI18n();

  const kindLabel = (moment: ClipMoment) => t(`moment.${moment.kind}`);

  const speedLabel = (speedKph: number) => t("moment.speed", { speed: n(Math.round(speedKph)) });

  const detailsOf = (moment: ClipMoment) => [
    ...(moment.speedKph === null ? [] : [speedLabel(moment.speedKph)]),
    ...(moment.assister === null ? [] : [t("moment.assist", { player: moment.assister })]),
  ];

  const playLabel = (kind: PlayKind) => t(`moment.${kind === "assist" ? "assistPlay" : kind}`);

  const modeLabel = (clip: Clip) => {
    const queue = queueOf(clip);
    const format = clip.teamSize > 0 ? t("mode.format", { size: clip.teamSize }) : "";

    return queue === null ? format : `${t(`mode.${queue}`)} ${format}`.trim();
  };

  const scoreLine = (clip: Clip) =>
    t("clip.score", {
      blue: clip.teamNames[0] || t("clip.blue"),
      blueScore: clip.score[0],
      orange: clip.teamNames[1] || t("clip.orange"),
      orangeScore: clip.score[1],
    });

  const captionOf = (clip: Clip) => {
    const headline = headlineOf(clip);

    if (headline === null) {
      return HASHTAGS;
    }

    const parameters = {
      assister: headline.assister ?? "",
      player: headline.player,
      speed: n(Math.round(headline.speedKph ?? 0)),
    };

    const sentence =
      headline.kind === "goal" && headline.assister !== null
        ? t("caption.goalAssisted", parameters)
        : t(`caption.${headline.kind}`, parameters);

    return `${sentence}\n\n${HASHTAGS}`;
  };

  return { captionOf, detailsOf, kindLabel, modeLabel, playLabel, scoreLine };
};
