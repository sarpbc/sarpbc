export const useArticleValidation = (fields: {
  title: Ref<string>;
  content: Ref<string>;
  slug?: Ref<string>;
}) => {
  const { t } = useI18n();
  const showErrors = ref(false);

  const titleError = computed(() =>
    showErrors.value && fields.title.value.trim() === ""
      ? t("page.news.validation.titleRequired")
      : null,
  );

  const slugError = computed(() =>
    showErrors.value && fields.slug !== undefined && fields.slug.value.trim() === ""
      ? t("page.news.validation.slugRequired")
      : null,
  );

  const contentError = computed(() =>
    showErrors.value && fields.content.value.trim() === ""
      ? t("page.news.validation.contentRequired")
      : null,
  );

  const validate = () => {
    showErrors.value = true;

    return titleError.value === null && slugError.value === null && contentError.value === null;
  };

  return { contentError, slugError, titleError, validate };
};
