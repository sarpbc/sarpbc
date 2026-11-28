<script lang="ts" setup>
import type { ManualEvent } from "@sarpbc/types";
import { getApiErrorMessage } from "@sarpbc/utils";

const route = useRoute();
const { t } = useI18n();
const localePath = useLocalePath();
const toast = useToast();
const reportError = useReportError();

const eventId = computed(() => String(route.params.id));
const formState = ref(eventToFormState(null));
const isSaving = ref(false);
const eventToDelete = ref<ManualEvent | null>(null);
const streamsOpen = ref(false);
const viewershipOpen = ref(false);
const sourceOpen = ref(false);
const correctionSource = ref("");
const { normalizeSourceUrl, sourceUrlError } = useSourceUrl();

const {
  data: event,
  status,
  error,
  refresh,
} = await useLazyAsyncData(
  () => `admin-manual-event-${eventId.value}`,
  () => getManualEvent(eventId.value),
  { server: false, watch: [eventId] },
);

const { data: leagues } = await useLazyAsyncData(
  "admin-tournament-leagues",
  () => getTournamentLeagues(),
  { default: () => [], server: false },
);

watch(
  event,
  (value) => {
    if (value) {
      formState.value = eventToFormState(value);
    }
  },
  { immediate: true },
);

const breadcrumbItems = computed(() => [
  { label: t("page.tournaments.title"), to: localePath("/tournaments") },
  { label: t("page.tournaments.events.title"), to: localePath("/tournaments/events") },
  { label: event.value?.name ?? eventId.value },
]);

const formatDate = (date: Date | string | null) =>
  date ? new Date(date).toLocaleDateString() : "-";

const saveSource = async (sourceUrl: string | null) => {
  event.value = await setEventSource(eventId.value, sourceUrl);
};

const handleSubmit = async () => {
  if (!event.value || isSaving.value || sourceUrlError(correctionSource.value)) {
    return;
  }

  if (!formState.value.name.trim()) {
    toast.add({ color: "danger", title: t("page.tournaments.events.form.nameRequired") });

    return;
  }

  const payload = buildEventPayload(formState.value, event.value);

  if (Object.keys(payload).length === 0) {
    toast.add({ color: "info", title: t("page.tournaments.events.edit.unchanged") });

    return;
  }

  isSaving.value = true;

  try {
    event.value = await updateEvent(event.value.id, {
      ...payload,
      sourceUrl: normalizeSourceUrl(correctionSource.value) ?? undefined,
    });
    correctionSource.value = "";
    toast.add({ color: "success", title: t("page.tournaments.events.edit.saved") });
  } catch (saveError) {
    reportError(saveError, t("page.tournaments.events.saveFailed"));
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
      <div v-if="event" class="flex flex-row gap-2">
        <SButton
          variant="secondary"
          icon="i-fluent-link-24-regular"
          :label="$t('source.action')"
          @click="sourceOpen = true"
        />
        <SButton
          variant="secondary"
          icon="i-fluent-live-24-regular"
          :label="$t('page.tournaments.streams.eventAction')"
          @click="streamsOpen = true"
        />
        <SButton
          variant="secondary"
          icon="i-fluent-people-audience-24-regular"
          :label="$t('page.tournaments.viewership.eventAction')"
          @click="viewershipOpen = true"
        />
        <SButton
          v-if="event.editable && event.stages.length === 0"
          icon="i-fluent-delete-24-regular"
          variant="secondary"
          danger
          :label="$t('page.tournaments.events.delete.title')"
          @click="eventToDelete = event"
        />
        <SButton
          icon="i-fluent-save-24-regular"
          :label="$t('page.tournaments.events.save')"
          :loading="isSaving"
          :disabled="!!sourceUrlError(correctionSource)"
          @click="handleSubmit"
        />
      </div>
    </template>

    <DashboardContent>
      <div class="flex flex-col gap-6">
        <p v-if="status === 'pending' || status === 'idle'" class="text-sm text-muted">
          {{ $t("page.tournaments.loading") }}
        </p>

        <SErrorState
          v-else-if="status === 'error' || !event"
          :message="getApiErrorMessage(error) ?? $t('page.tournaments.events.loadOneError')"
          @retry="refresh()"
        />

        <template v-else>
          <div>
            <h1 class="text-2xl font-semibold tracking-tight">
              {{ $t("page.tournaments.events.edit.title") }}
            </h1>
            <p class="mt-1 text-sm text-muted">
              {{
                event.editable
                  ? $t("page.tournaments.events.edit.subtitle")
                  : $t("page.tournaments.events.edit.synced")
              }}
            </p>
            <SourceLink :url="event.sourceUrl" class="mt-1" />
          </div>

          <form @submit.prevent="handleSubmit">
            <TournamentEventForm v-model="formState" :leagues="leagues" :disabled="isSaving">
              <SourceCorrectionField
                v-if="!event.editable"
                v-model="correctionSource"
                :current="event.sourceUrl"
                :disabled="isSaving"
              />
            </TournamentEventForm>
          </form>

          <section class="flex max-w-2xl flex-col gap-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-sm font-semibold">
                {{ $t("page.tournaments.events.stages.title") }}
              </h2>
              <SButton
                variant="secondary"
                size="sm"
                icon="i-fluent-add-24-regular"
                :label="$t('page.tournaments.create.action')"
                :to="localePath('/tournaments/create')"
              />
            </div>
            <p class="text-sm text-muted">{{ $t("page.tournaments.events.stages.hint") }}</p>
            <p
              v-if="event.stages.length === 0"
              class="rounded-lg border border-default p-4 text-sm text-muted"
            >
              {{ $t("page.tournaments.events.stages.empty") }}
            </p>
            <ul v-else class="divide-y divide-default rounded-lg border border-default">
              <li
                v-for="stage in event.stages"
                :key="stage.id"
                class="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <div class="flex min-w-0 flex-col">
                  <span class="font-medium">{{ stage.name }}</span>
                  <span v-if="stage.beginAt || stage.endAt" class="text-xs text-muted">
                    {{ formatDate(stage.beginAt) }} – {{ formatDate(stage.endAt) }}
                  </span>
                </div>
                <SButton
                  variant="tertiary"
                  size="sm"
                  icon="i-fluent-edit-24-regular"
                  :label="$t('page.tournaments.edit.action')"
                  :to="localePath(`/tournaments/${stage.id}/edit`)"
                />
              </li>
            </ul>
          </section>
        </template>
      </div>
    </DashboardContent>

    <StreamEditor
      v-if="event"
      v-model:open="streamsOpen"
      :path="`/events/${event.id}/streams`"
      :title="$t('page.tournaments.streams.title', { name: event.name })"
    />

    <ViewershipEditor
      v-if="event"
      v-model:open="viewershipOpen"
      :path="`/events/${event.id}/viewership`"
      :title="$t('page.tournaments.viewership.title', { name: event.name })"
    />

    <SourceDialog
      v-if="event"
      v-model:open="sourceOpen"
      :name="event.name"
      :source-url="event.sourceUrl"
      :save="saveSource"
    />

    <ConfirmDeleteModal
      v-model:target="eventToDelete"
      :title="$t('page.tournaments.events.delete.title')"
      :confirm-label="$t('page.tournaments.events.delete.confirmButton')"
      :message="(target) => $t('page.tournaments.events.delete.confirm', { name: target.name })"
      :remove="(target) => deleteEvent(target.id)"
      @deleted="navigateTo(localePath('/tournaments/events'))"
    />
  </NuxtLayout>
</template>
