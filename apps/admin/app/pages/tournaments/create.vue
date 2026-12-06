<script lang="ts" setup>
import { getApiErrorMessage } from "@sarpbc/utils";

const { t } = useI18n();
const localePath = useLocalePath();
const toast = useToast();
const reportError = useReportError();

const formState = ref(createEmptyTournamentFormState());
const slugAuto = ref(true);
const isSaving = ref(false);
const isUploading = ref(false);

const breadcrumbItems = computed(() => [
  { label: t("page.tournaments.title"), to: localePath("/tournaments") },
  { label: t("page.tournaments.create.title") },
]);

const { leagues, events, teams, eventsPending, teamsPending, error, refresh } =
  await useTournamentFormOptions();

const handleSubmit = async () => {
  if (isSaving.value || isUploading.value) {
    return;
  }

  const validationError = validateManualTournamentForm(formState.value);

  if (validationError) {
    toast.add({ color: "danger", title: t(`page.tournaments.form.errors.${validationError}`) });

    return;
  }

  isSaving.value = true;

  try {
    const created = await createTournament(buildManualTournamentPayload(formState.value, null));
    toast.add({ color: "success", title: t("page.tournaments.create.saved") });
    await navigateTo(localePath(`/tournaments/${created.id}/edit`));
  } catch (saveError) {
    reportError(saveError, t("page.tournaments.form.saveFailed"));
  } finally {
    isSaving.value = false;
  }
};
</script>

<template>
  <NuxtLayout name="header">
    <template #breadcrumb>
      <SBreadcrumb :items="breadcrumbItems" />
    </template>
    <template #action>
      <SButton
        type="button"
        icon="i-fluent-save-24-regular"
        :label="$t('page.tournaments.form.save')"
        :loading="isSaving"
        :disabled="isUploading"
        @click="handleSubmit"
      />
    </template>

    <DashboardContent>
      <div class="flex flex-col gap-6">
        <div>
          <h1 class="text-2xl font-semibold tracking-tight">
            {{ $t("page.tournaments.create.title") }}
          </h1>
          <p class="mt-1 text-sm text-muted">
            {{ $t("page.tournaments.create.subtitle") }}
          </p>
        </div>

        <SErrorState
          v-if="error"
          :message="getApiErrorMessage(error) ?? $t('common.loadFailed')"
          @retry="refresh()"
        />

        <TournamentManualForm
          v-else
          v-model="formState"
          v-model:slug-auto="slugAuto"
          :original="null"
          :events="events"
          :events-pending="eventsPending"
          :leagues="leagues"
          :teams="teams"
          :teams-pending="teamsPending"
          :image-disabled="isSaving"
          @update:uploading="isUploading = $event"
        />
      </div>
    </DashboardContent>
  </NuxtLayout>
</template>
