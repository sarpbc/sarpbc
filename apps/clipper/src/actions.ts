import { useToast } from "@sarpbc/design";
import { useI18n } from "vue-i18n";

import { copyFile, deleteClip } from "./api.ts";

export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

/** Clip actions shared by the library and the editor, reporting a failure in a toast. */
export const useClipActions = () => {
  const { t } = useI18n();
  const toast = useToast();

  const copy = async (path: string) => {
    try {
      await copyFile(path);
      toast.add({ color: "success", title: t("clip.copied") });
    } catch (error) {
      toast.add({ color: "danger", description: String(error), title: t("clip.copyFailed") });
    }
  };

  const remove = async (id: string) => {
    try {
      await deleteClip(id);

      return true;
    } catch (error) {
      toast.add({ color: "danger", description: String(error), title: t("clip.deleteFailed") });

      return false;
    }
  };

  return { copy, remove };
};
