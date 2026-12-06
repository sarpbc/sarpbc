<script lang="ts" setup>
import type { Viewership, ViewershipScope } from "@sarpbc/types";
import { VIEWERSHIP_SCOPES } from "@sarpbc/types";
import {
  parseViewership,
  VIEWERSHIP_SOURCE_NAME_MAX_LENGTH,
  VIEWERSHIP_SOURCE_URL_MAX_LENGTH,
} from "@sarpbc/utils";
import type { ViewershipError } from "@sarpbc/utils";

interface ViewershipForm {
  peakViewers: string;
  averageViewers: string;
  scope: ViewershipScope;
  measuredAt: string;
  sourceName: string;
  sourceUrl: string;
}

const { path, title } = defineProps<{
  path: string;
  title: string;
}>();

const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const toast = useToast();
const reportError = useReportError();

const form = ref<ViewershipForm>({
  averageViewers: "",
  measuredAt: "",
  peakViewers: "",
  scope: "official",
  sourceName: "",
  sourceUrl: "",
});

const stored = ref(false);
const saving = ref(false);

const scopeOptions = computed(() =>
  VIEWERSHIP_SCOPES.map((scope) => ({
    label: t(`page.tournaments.viewership.scopes.${scope}`),
    value: scope,
  })),
);

const toCount = (value: string) => (value.trim() === "" ? Number.NaN : Number(value));

const fieldOf = (error: ViewershipError) => {
  switch (error) {
    case "invalid-peak": {
      return "peakViewers";
    }

    case "invalid-average":
    case "average-above-peak": {
      return "averageViewers";
    }

    case "missing-source-name":
    case "source-name-too-long": {
      return "sourceName";
    }

    case "invalid-source-url":
    case "source-url-not-https":
    case "forbidden-source": {
      return "sourceUrl";
    }

    case "invalid-measured-at": {
      return "measuredAt";
    }

    default: {
      const exhaustive: never = error;

      return exhaustive;
    }
  }
};

const parsed = computed(() => {
  const values = form.value;

  return parseViewership({
    averageViewers: values.averageViewers.trim() === "" ? null : toCount(values.averageViewers),
    measuredAt: values.measuredAt ? new Date(values.measuredAt).toISOString() : null,
    peakViewers: toCount(values.peakViewers),
    scope: values.scope,
    sourceName: values.sourceName,
    sourceUrl: values.sourceUrl,
  });
});

const feedback = (field: ReturnType<typeof fieldOf>) => {
  const result = parsed.value;

  return result.ok || fieldOf(result.error) !== field
    ? {}
    : { error: t(`page.tournaments.viewership.errors.${result.error}`) };
};

const apply = (viewership: Viewership | null) => {
  stored.value = viewership !== null;
  form.value = {
    averageViewers: viewership?.averageViewers?.toString() ?? "",
    measuredAt: formatDateTimeForInput(viewership?.measuredAt),
    peakViewers: viewership?.peakViewers.toString() ?? "",
    scope: viewership?.scope ?? "official",
    sourceName: viewership?.sourceName ?? "",
    sourceUrl: viewership?.sourceUrl ?? "",
  };
};

const load = async () => {
  const response = await getViewership(path);

  apply(response.viewership);
};

const save = async (viewership: Viewership | null, message: string) => {
  saving.value = true;

  try {
    const response = await setViewership(path, viewership);

    apply(response.viewership);
    toast.add({ color: "success", title: message });
    open.value = false;
  } catch (error) {
    reportError(error, t("page.tournaments.viewership.saveError"));
  } finally {
    saving.value = false;
  }
};

const submit = () => {
  const result = parsed.value;

  if (result.ok) {
    void save(result.viewership, t("page.tournaments.viewership.saved"));
  }
};
</script>

<template>
  <DashboardLoadedModal
    v-model:open="open"
    :title="title"
    size="lg"
    prefix="page.tournaments.viewership"
    :load="load"
  >
    <form
      id="viewership-form"
      class="grid grid-cols-1 gap-3 sm:grid-cols-2"
      @submit.prevent="submit"
    >
      <SFormField
        :label="t('page.tournaments.viewership.peakViewers')"
        required
        v-bind="feedback('peakViewers')"
      >
        <SInput v-model="form.peakViewers" inputmode="numeric" autocomplete="off" class="w-full" />
      </SFormField>

      <SFormField
        :label="t('page.tournaments.viewership.averageViewers')"
        :hint="t('page.tournaments.viewership.optional')"
        v-bind="feedback('averageViewers')"
      >
        <SInput
          v-model="form.averageViewers"
          inputmode="numeric"
          autocomplete="off"
          class="w-full"
        />
      </SFormField>

      <SFormField :label="t('page.tournaments.viewership.scope')">
        <SSelect v-model="form.scope" :items="scopeOptions" class="w-full" />
      </SFormField>

      <SFormField
        :label="t('page.tournaments.viewership.measuredAt')"
        :hint="t('page.tournaments.viewership.optional')"
        v-bind="feedback('measuredAt')"
      >
        <SInput v-model="form.measuredAt" type="datetime-local" step="1" class="w-full" />
      </SFormField>

      <SFormField
        :label="t('page.tournaments.viewership.sourceName')"
        required
        v-bind="feedback('sourceName')"
      >
        <SInput
          v-model="form.sourceName"
          :maxlength="VIEWERSHIP_SOURCE_NAME_MAX_LENGTH"
          autocomplete="off"
          class="w-full"
          :placeholder="t('page.tournaments.viewership.sourceNamePlaceholder')"
        />
      </SFormField>

      <SFormField
        :label="t('page.tournaments.viewership.sourceUrl')"
        required
        v-bind="feedback('sourceUrl')"
      >
        <SInput
          v-model="form.sourceUrl"
          type="url"
          inputmode="url"
          :maxlength="VIEWERSHIP_SOURCE_URL_MAX_LENGTH"
          class="w-full"
          :placeholder="t('page.tournaments.viewership.sourceUrlPlaceholder')"
        />
      </SFormField>

      <p class="text-xs text-muted sm:col-span-2">
        {{ t("page.tournaments.viewership.sourceRules") }}
      </p>
    </form>

    <template #secondary="{ blocked }">
      <SButton
        variant="secondary"
        danger
        icon="i-fluent-delete-24-regular"
        :label="t('page.tournaments.viewership.clear')"
        :disabled="blocked || !stored || saving"
        @click="save(null, t('page.tournaments.viewership.cleared'))"
      />
    </template>
    <template #save="{ blocked }">
      <SButton
        type="submit"
        form="viewership-form"
        :label="t('page.tournaments.viewership.save')"
        :loading="saving"
        :disabled="blocked || !parsed.ok"
      />
    </template>
  </DashboardLoadedModal>
</template>
