import type { MaybeRefOrGetter } from "vue";
import { buildBreadcrumbList } from "~/utils/structuredData/entity";
import { serializeJsonLd } from "~/utils/structuredData/json-ld";
import type { JsonLdNode } from "~/utils/structuredData/json-ld";

const setJsonLd = (key: string, data: MaybeRefOrGetter<JsonLdNode | null | undefined>) => {
  useHead({
    script: computed(() => {
      const payload = toValue(data);

      return payload
        ? [{ innerHTML: serializeJsonLd(payload), key, type: "application/ld+json" }]
        : [];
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
    const trail = computed(() => {
      const own = toValue(items);

      return own
        ? [{ name: t("general.home"), unlocalizedPath: "/" }, ...own].map((item) => ({
            name: item.name,
            path: localePath(item.unlocalizedPath),
          }))
        : null;
    });

    setJsonLd("ld-json-breadcrumbs", () => (trail.value ? buildBreadcrumbList(trail.value) : null));

    return trail;
  };

  return { setBreadcrumbs, setJsonLd };
};
