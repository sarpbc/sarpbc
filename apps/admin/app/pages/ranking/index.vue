<script lang="ts" setup>
import type { RankingCategory } from "@sarpbc/types";

const { t, n } = useI18n();
const toast = useToast();
const reportError = useReportError();

const { data, status, refresh } = useLazyAsyncData(
  "admin-ranking",
  async () => {
    const [settings, categories, events, entries] = await Promise.all([
      getRankingSettings(),
      getRankingCategories(),
      getRankingEvents(),
      getRankingPreview(),
    ]);

    return { categories, entries, events, settings };
  },
  { server: false },
);

const shownStatus = computed(() =>
  data.value && status.value === "pending" ? "success" : status.value,
);

const saving = ref(false);
const toDelete = ref<RankingCategory | null>(null);

const apply = async (change: Promise<void>) => {
  saving.value = true;

  try {
    await change;
    toast.add({ color: "success", title: t("page.ranking.saved") });
    await refresh();
  } catch (error) {
    reportError(error, t("page.ranking.failed"));
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <NuxtLayout name="header">
    <template #breadcrumb>
      <SBreadcrumb :items="[{ label: $t('page.ranking.title') }]" />
    </template>

    <DashboardContent>
      <div class="flex flex-col gap-6">
        <p class="max-w-prose text-sm text-muted">{{ $t("page.ranking.description") }}</p>

        <div class="grid gap-8 xl:grid-cols-[minmax(0,1fr)_24rem] xl:items-start">
          <div class="flex min-w-0 flex-col gap-8">
            <DashboardSection
              :title="$t('page.ranking.categories.title')"
              :status="shownStatus"
              :error-label="$t('page.ranking.loadError')"
              @retry="refresh()"
            >
              <p class="max-w-prose text-sm text-muted">
                {{ $t("page.ranking.categories.hint") }}
              </p>
              <div v-if="data" class="flex flex-col gap-3">
                <RankingCategoryForm
                  v-for="category in data.categories"
                  :key="category.id"
                  :category="category"
                  :saving="saving"
                  @save="apply(updateRankingCategory(category.id, $event))"
                  @remove="toDelete = category"
                />
                <RankingCategoryForm
                  :key="`new-${data.categories.length}`"
                  :saving="saving"
                  @save="apply(createRankingCategory($event))"
                />
              </div>
            </DashboardSection>

            <DashboardSection
              :title="$t('page.ranking.settings.title')"
              :status="shownStatus"
              :error-label="$t('page.ranking.loadError')"
              @retry="refresh()"
            >
              <RankingSettingsForm
                v-if="data"
                :settings="data.settings"
                :saving="saving"
                @save="apply(updateRankingSettings($event))"
              />
            </DashboardSection>

            <DashboardSection
              :title="$t('page.ranking.events.title')"
              :status="shownStatus"
              :empty="data?.events.length === 0"
              :empty-label="$t('page.ranking.events.empty')"
              :error-label="$t('page.ranking.loadError')"
              @retry="refresh()"
            >
              <RankingEventList
                v-if="data"
                :events="data.events"
                :categories="data.categories"
                :saving="saving"
                @classify="
                  (eventId, categoryId) => apply(classifyRankingEvent(eventId, categoryId))
                "
              />
            </DashboardSection>
          </div>

          <DashboardSection
            :title="$t('page.ranking.preview.title')"
            :status="shownStatus"
            :empty="data?.entries.length === 0"
            :empty-label="$t('page.ranking.preview.empty')"
            :error-label="$t('page.ranking.loadError')"
            @retry="refresh()"
          >
            <ol v-if="data" class="flex flex-col divide-y divide-default">
              <li
                v-for="entry in data.entries"
                :key="entry.team.slug"
                class="grid grid-cols-[2rem_minmax(0,1fr)_auto] gap-2 py-2 text-sm tabular-nums"
              >
                <span class="text-muted">{{ entry.rank }}</span>
                <span class="truncate font-medium" translate="no">{{ entry.team.name }}</span>
                <span>{{ n(entry.points) }}</span>
              </li>
            </ol>
          </DashboardSection>
        </div>
      </div>
    </DashboardContent>

    <ConfirmDeleteModal
      v-model:target="toDelete"
      :title="$t('page.ranking.categories.delete.title')"
      :confirm-label="$t('page.ranking.categories.delete.confirmButton')"
      :message="(target) => t('page.ranking.categories.delete.confirm', { name: target.name })"
      :remove="(target) => deleteRankingCategory(target.id)"
      @deleted="refresh()"
    />
  </NuxtLayout>
</template>
