<script lang="ts" setup>
import { getApiErrorMessage } from "@sarpbc/utils";

const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const reportError = useReportError();
const playerId = String(route.params.id);

const isSavingPlayer = ref(false);
const sourceOpen = ref(false);
const correctionSource = ref("");
const { normalizeSourceUrl, sourceUrlError } = useSourceUrl();

const playerForm = ref({
  birthday: "",
  firstName: "",
  imageUrl: "",
  lastName: "",
  name: "",
  nationality: "",
});

const {
  data: player,
  status,
  error,
  refresh,
} = await useLazyAsyncData(`admin-player-${playerId}`, () => getPlayerById(playerId), {
  server: false,
});

const breadcrumbItems = computed(() => [
  { label: t("page.players.title"), to: localePath("/players") },
  { label: player.value?.name ?? playerId },
]);

watch(
  player,
  (p) => {
    if (p) {
      playerForm.value = {
        birthday: formatDateForInput(p.birthday),
        firstName: p.firstName ?? "",
        imageUrl: p.imageUrl ?? "",
        lastName: p.lastName ?? "",
        name: p.name,
        nationality: p.nationality ?? "",
      };
    }
  },
  { immediate: true },
);

const saveSource = async (sourceUrl: string | null) => {
  player.value = await updatePlayer(playerId, { sourceUrl });
};

const savePlayer = async () => {
  if (!playerForm.value.name || sourceUrlError(correctionSource.value)) {
    return;
  }

  isSavingPlayer.value = true;

  try {
    player.value = await updatePlayer(playerId, {
      ...withoutBlank(playerForm.value),
      sourceUrl: normalizeSourceUrl(correctionSource.value) ?? undefined,
    });
    correctionSource.value = "";
  } catch (saveError) {
    reportError(saveError);
  } finally {
    isSavingPlayer.value = false;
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
        v-if="player"
        icon="i-fluent-save-24-regular"
        :label="$t('page.players.save')"
        :loading="isSavingPlayer"
        :disabled="!playerForm.name || !!sourceUrlError(correctionSource)"
        @click="savePlayer"
      />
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
            {{ $t("page.players.info.title") }}
          </h2>
          <div v-if="player" class="mb-4 flex flex-row items-center gap-2">
            <SourceLink :url="player.sourceUrl" class="min-w-0" />
            <SButton
              variant="secondary"
              size="sm"
              icon="i-fluent-link-24-regular"
              :label="$t('source.action')"
              @click="sourceOpen = true"
            />
          </div>
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
            <PlayerFields v-model="playerForm" />
            <SourceCorrectionField
              v-if="player?.source === 'pandascore'"
              v-model="correctionSource"
              :current="player.sourceUrl"
              :disabled="isSavingPlayer"
              class="md:col-span-2"
            />
          </div>
        </div>

        <ContractsPanel owner="player" :owner-id="playerId" />
      </div>
    </DashboardContent>

    <SourceDialog
      v-if="player"
      v-model:open="sourceOpen"
      :name="player.name"
      :source-url="player.sourceUrl"
      :save="saveSource"
    />
  </NuxtLayout>
</template>
