export const useArticleValidation = (fields: {
  title: Ref<string>;
  titleFr: Ref<string>;
  slug?: Ref<string>;
}) => {
  const { t } = useI18n();
  const showErrors = ref(false);

  const titleError = computed(() =>
    showErrors.value && fields.title.value.trim() === "" && fields.titleFr.value.trim() === ""
      ? t("page.news.validation.titleRequired")
      : null,
  );

  const slugError = computed(() =>
    showErrors.value && fields.slug !== undefined && fields.slug.value.trim() === ""
      ? t("page.news.validation.slugRequired")
      : null,
  );

  const validate = () => {
    showErrors.value = true;

    return titleError.value === null && slugError.value === null;
  };

  return { slugError, titleError, validate };
};
