import type { MaybeRefOrGetter } from "vue";
import { buildBreadcrumbList } from "~/utils/structuredData/entity";
import { compactJsonLd, serializeJsonLd } from "~/utils/structuredData/json-ld";
import type { JsonLdNode } from "~/utils/structuredData/json-ld";

const setJsonLd = (key: string, data: MaybeRefOrGetter<JsonLdNode | null | undefined>) => {
  useHead({
    script: computed(() => {
      const payload = toValue(data);

      if (!payload) {
        return [];
      }

      return [
        {
          innerHTML: serializeJsonLd(compactJsonLd(payload)),
          key,
          type: "application/ld+json",
        },
      ];
    }),
  });
};

interface BreadcrumbItem {
  name: string;
  unlocalizedPath: string;
}

export const useStructuredData = () => {
  const { t } = useI18n();
  const localePath = useLocalePath();

  const setBreadcrumbs = (items: MaybeRefOrGetter<readonly BreadcrumbItem[] | null>) => {
    setJsonLd("ld-json-breadcrumbs", () => {
      const trail = toValue(items);

      return trail
        ? buildBreadcrumbList(
            [{ name: t("general.home"), unlocalizedPath: "/" }, ...trail].map((item) => ({
              name: item.name,
              path: localePath(item.unlocalizedPath),
            })),
          )
        : null;
    });
  };

  return { setBreadcrumbs, setJsonLd };
};
