import { useI18n } from "vue-i18n";

import type { Clip, ClipMoment } from "./api.ts";
import { headlineOf } from "./clip.ts";
import type { PlayKind } from "./clip.ts";

const HASHTAGS = "#RocketLeague #RocketLeagueClips #sarpbc";

/** The translated wording of a clip, shared by the library and the editor. */
export const useClipLabels = () => {
  const { n, t } = useI18n();

  const kindLabel = (moment: ClipMoment) => t(`moment.${moment.kind}`);

  const playLabel = (kind: PlayKind) => t(`moment.${kind === "assist" ? "assistPlay" : kind}`);

  const modeLabel = (clip: Clip) => {
    const format = clip.teamSize > 0 ? t("mode.format", { size: clip.teamSize }) : "";

    return clip.queue === "other" ? format : `${t(`mode.${clip.queue}`)} ${format}`.trim();
  };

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

  return { captionOf, kindLabel, modeLabel, playLabel };
};
