<script setup lang="ts">
import type { NewsType } from "@sarpbc/types";

const open = defineModel<boolean>("open", { required: true });
const title = defineModel<string>("title", { required: true });
const titleFr = defineModel<string>("titleFr", { required: true });
const slug = defineModel<string>("slug", { required: true });
const type = defineModel<NewsType>("type", { required: true });
const imageUrl = defineModel<string | null>("imageUrl", { required: true });

const {
  heading,
  saving,
  slugRequired = false,
} = defineProps<{
  heading: string;
  saving: boolean;
  slugRequired?: boolean;
}>();

const emit = defineEmits<{ save: [] }>();

const { t } = useI18n();
const showErrors = ref(false);

const titleError = computed(() =>
  showErrors.value && title.value.trim() === "" && titleFr.value.trim() === ""
    ? t("page.news.validation.titleRequired")
    : null,
);

const slugError = computed(() =>
  showErrors.value && slugRequired && slug.value.trim() === ""
    ? t("page.news.validation.slugRequired")
    : null,
);

const save = () => {
  showErrors.value = true;

  if (titleError.value === null && slugError.value === null) {
    emit("save");
  }
};
</script>

<template>
  <SModal v-model:open="open" :title="heading" :dismissible="!saving">
    <SButton :label="$t('common.save')" />

    <template #body>
      <div class="flex flex-col gap-4">
        <SFormField :label="$t('page.news.locale.titleEn')" :error="titleError">
          <SInput v-model="title" class="w-full" autocomplete="off" spellcheck="false" />
        </SFormField>
        <SFormField
          :label="$t('page.news.locale.titleFr')"
          :hint="$t('page.news.locale.fallbackHint')"
        >
          <SInput v-model="titleFr" class="w-full" autocomplete="off" spellcheck="false" />
        </SFormField>
        <SFormField
          :label="$t('page.news.create.slugField')"
          :hint="$t('page.news.create.slugHint')"
          :required="slugRequired"
          :error="slugError"
        >
          <SInput
            v-model="slug"
            class="w-full"
            :placeholder="$t('page.news.create.slugPlaceholder')"
            spellcheck="false"
            autocomplete="off"
            @keydown.enter="save"
          />
        </SFormField>
        <SFormField :label="$t('page.news.type.label')">
          <SRadioGroup
            v-model="type"
            orientation="horizontal"
            :items="[
              { value: 'article', label: $t('page.news.type.article') },
              { value: 'short', label: $t('page.news.type.short') },
            ]"
          />
        </SFormField>
        <slot />
        <SFormField :label="$t('page.news.cover.label')">
          <ImageUpload
            target="news"
            v-model:image-url="imageUrl"
            :article-slug="slug"
            :article-title="title || titleFr"
          />
        </SFormField>
      </div>
    </template>

    <template #footer>
      <SButton
        variant="secondary"
        :label="$t('page.news.create.cancel')"
        :disabled="saving"
        @click="open = false"
      />
      <SButton :label="$t('common.save')" :loading="saving" :disabled="saving" @click="save" />
    </template>
  </SModal>
</template>
