<script lang="ts" setup>
import type { Team } from "@sarpbc/types";
import { getApiErrorMessage } from "@sarpbc/utils";

const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const reportError = useReportError();
const teamId = String(route.params.id);

const isSavingTeam = ref(false);
const sourceOpen = ref(false);
const correctionSource = ref("");
const teamToDelete = ref<Team | null>(null);
const { normalizeSourceUrl, sourceUrlError } = useSourceUrl();

const teamForm = ref({ imageUrl: "", location: "", name: "" });
const national = ref(false);

const {
  data: team,
  status,
  error,
  refresh,
} = await useLazyAsyncData(`admin-team-${teamId}`, () => getTeamById(teamId), {
  server: false,
});

const breadcrumbItems = computed(() => [
  { label: t("page.teams.title"), to: localePath("/teams") },
  { label: team.value?.name ?? teamId },
]);

watch(
  team,
  (p) => {
    if (p) {
      teamForm.value = { imageUrl: p.imageUrl ?? "", location: p.location ?? "", name: p.name };
      national.value = p.national;
    }
  },
  { immediate: true },
);

const saveSource = async (sourceUrl: string | null) => {
  team.value = await updateTeam(teamId, { sourceUrl });
};

const saveTeam = async () => {
  if (!teamForm.value.name || sourceUrlError(correctionSource.value)) {
    return;
  }

  isSavingTeam.value = true;

  try {
    team.value = await updateTeam(teamId, {
      ...withoutBlank(teamForm.value),
      national: national.value,
      sourceUrl: normalizeSourceUrl(correctionSource.value) ?? undefined,
    });
    correctionSource.value = "";
  } catch (saveError) {
    reportError(saveError);
  } finally {
    isSavingTeam.value = false;
  }
};
</script>

<template>
  <NuxtLayout name="header">
    <template #breadcrumb>
      <SBreadcrumb :items="breadcrumbItems" />
    </template>
    <template #action>
      <div v-if="team" class="flex flex-row gap-2">
        <SButton
          v-if="team.source !== 'pandascore'"
          icon="i-fluent-delete-24-regular"
          variant="secondary"
          danger
          :label="$t('page.teams.delete.title')"
          @click="teamToDelete = team"
        />
        <SButton
          icon="i-fluent-save-24-regular"
          :label="$t('page.teams.save')"
          :loading="isSavingTeam"
          :disabled="!teamForm.name || !!sourceUrlError(correctionSource)"
          @click="saveTeam"
        />
      </div>
    </template>

    <DashboardContent>
      <SErrorState
        v-if="status === 'error'"
        :message="getApiErrorMessage(error) ?? $t('common.loadFailed')"
        @retry="refresh()"
      />

      <div v-else class="flex flex-col gap-6">
        <div>
          <h2 class="mb-3 text-base font-semibold">
            {{ $t("page.teams.info.title") }}
          </h2>
          <div v-if="team" class="mb-4 flex flex-row items-center gap-2">
            <SourceLink :url="team.sourceUrl" class="min-w-0" />
            <SButton
              variant="secondary"
              size="sm"
              icon="i-fluent-link-24-regular"
              :label="$t('source.action')"
              @click="sourceOpen = true"
            />
          </div>
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
            <TeamFields v-model="teamForm" />
            <SSwitch
              v-model="national"
              :label="$t('page.teams.fields.national')"
              :description="$t('page.teams.fields.nationalHint')"
            />
            <SourceCorrectionField
              v-if="team && team.pandascoreId !== null"
              v-model="correctionSource"
              :current="team.sourceUrl"
              :disabled="isSavingTeam"
              class="md:col-span-2"
            />
          </div>
        </div>

        <TeamAliases v-if="team" :team-id="teamId" :aliases="team.aliases" @changed="refresh()" />

        <ContractsPanel owner="team" :owner-id="teamId" />
      </div>
    </DashboardContent>

    <ConfirmDeleteModal
      v-model:target="teamToDelete"
      :title="$t('page.teams.delete.title')"
      :confirm-label="$t('page.teams.delete.confirm_button')"
      :message="(target) => $t('page.teams.delete.confirm', { name: target.name })"
      :remove="(target) => deleteTeam(target.id)"
      @deleted="navigateTo(localePath('/teams'))"
    />

    <SourceDialog
      v-if="team"
      v-model:open="sourceOpen"
      :name="team.name"
      :source-url="team.sourceUrl"
      :save="saveSource"
    />
  </NuxtLayout>
</template>
