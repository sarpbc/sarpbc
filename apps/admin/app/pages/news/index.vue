<script lang="ts" setup>
import { watchDebounced } from "@vueuse/core";
import type { NewsArticleAdmin, NewsType } from "@sarpbc/types";
import type { MenuItem, TableColumn, TableRow } from "@sarpbc/design";
import { getApiErrorMessage, hasFrenchTranslation } from "@sarpbc/utils";

const { t } = useI18n();
const config = useRuntimeConfig();
const localePath = useLocalePath();
const toast = useToast();
const reportError = useReportError();

const dateFormatter = useDateFormatter({ day: "numeric", month: "short", year: "numeric" });

const items = [
  {
    label: t("page.news.title"),
  },
];

const columns: TableColumn<NewsArticleAdmin>[] = [
  {
    accessorKey: "title",
    cell: ({ row }) => row.original.title || row.original.titleFr,
    header: t("page.news.columns.title"),
  },
  {
    accessorKey: "author",
    header: t("page.news.columns.author"),
  },
  {
    cell: ({ row }) => {
      const english = row.original.title.trim() !== "" && row.original.content.trim() !== "";

      const french = hasFrenchTranslation({
        contentFr: row.original.contentFr ?? null,
        titleFr: row.original.titleFr ?? null,
      });

      if (english && french) {
        return t("page.news.locale.enFr");
      }

      return french ? t("page.news.locale.frOnly") : t("page.news.locale.enOnly");
    },
    header: t("page.news.columns.languages"),
    id: "languages",
  },
  {
    accessorKey: "type",
    cell: ({ row }) => {
      const value = row.original.type;

      return value === "article" ? t("page.news.type.article") : t("page.news.type.short");
    },
    header: t("page.news.columns.format"),
  },
  {
    header: t("page.news.columns.status"),
    id: "status",
  },
  {
    accessorKey: "publishedAt",
    cell: ({ row }) =>
      row.original.publishedAt === null
        ? "—"
        : dateFormatter.value.format(new Date(row.original.publishedAt)),
    header: t("page.news.columns.publishedAt"),
  },
  {
    header: "",
    id: "actions",
  },
];

const searchInput = ref("");
const statusFilter = ref<"all" | "draft" | "published">("all");
const typeFilter = ref<"all" | NewsType>("all");

const statusItems = computed(() => [
  { label: t("page.news.filters.allStatuses"), value: "all" },
  { label: t("page.news.status.published"), value: "published" },
  { label: t("page.news.status.draft"), value: "draft" },
]);

const typeItems = computed(() => [
  { label: t("page.news.filters.allFormats"), value: "all" },
  { label: t("page.news.type.short"), value: "short" },
  { label: t("page.news.type.article"), value: "article" },
]);

const {
  items: newsArticles,
  total,
  page,
  search,
  limit,
  status,
  error,
  refresh,
} = useAdminList(
  "admin-news-articles",
  async (range) => {
    const response = await getNewsArticlesAdmin({
      ...range,
      status: statusFilter.value === "all" ? null : statusFilter.value,
      type: typeFilter.value === "all" ? null : typeFilter.value,
    });

    return { items: response.data, total: response.total };
  },
  [statusFilter, typeFilter],
);

watchDebounced(
  searchInput,
  (value) => {
    search.value = value.trim();
  },
  { debounce: SEARCH_DEBOUNCE_MS },
);

const isFiltered = computed(
  () => search.value !== "" || statusFilter.value !== "all" || typeFilter.value !== "all",
);

const articleToRename = ref<NewsArticleAdmin | null>(null);
const isRenameModalOpen = ref(false);
const renameTitle = ref("");
const renameTitleFr = ref("");
const isRenaming = ref(false);

const articleToDelete = ref<NewsArticleAdmin | null>(null);
const isPublishing = ref(false);

const selectRow = (e: Event, row: TableRow<NewsArticleAdmin>) => {
  e.preventDefault();
  navigateTo(localePath(`/news/${row.original.slug}`));
};

const openRenameModal = (article: NewsArticleAdmin) => {
  articleToRename.value = article;
  renameTitle.value = article.title;
  renameTitleFr.value = article.titleFr ?? "";
  isRenameModalOpen.value = true;
};

const togglePublish = async (article: NewsArticleAdmin) => {
  if (isPublishing.value) {
    return;
  }

  isPublishing.value = true;

  try {
    await (article.isDraft ? publishNewsArticle(article.slug) : unpublishNewsArticle(article.slug));

    article.isDraft = !article.isDraft;
    toast.add({
      color: "success",
      title: article.isDraft ? t("page.news.edit.unpublished") : t("page.news.edit.published"),
    });
  } catch (publishError) {
    reportError(publishError, t("page.news.edit.publishFailed"));
  } finally {
    isPublishing.value = false;
  }
};

const articleActions = (article: NewsArticleAdmin) => [
  [
    {
      icon: "i-fluent-edit-24-regular",
      label: t("page.news.actions.editName"),
      onSelect: () => openRenameModal(article),
    },
    ...(article.isDraft
      ? []
      : [
          {
            icon: "i-fluent-open-24-regular",
            label: t("page.news.actions.viewOnSite"),
            onSelect: () => {
              window.open(
                `${config.public.publicSiteUrl}/news/${article.slug}`,
                "_blank",
                "noopener",
              );
            },
          },
        ]),
    {
      icon: article.isDraft
        ? "i-fluent-checkmark-circle-24-regular"
        : "i-fluent-eye-off-24-regular",
      label: article.isDraft ? t("page.news.edit.publish") : t("page.news.edit.unpublish"),
      onSelect: () => togglePublish(article),
    },
  ],
  [
    {
      danger: true,
      icon: "i-fluent-delete-24-regular",
      label: t("page.news.actions.delete"),
      onSelect: () => (articleToDelete.value = article),
    },
  ],
];

const saveTitle = async () => {
  if (!articleToRename.value || (!renameTitle.value.trim() && !renameTitleFr.value.trim())) {
    return;
  }

  isRenaming.value = true;

  try {
    await editNewsArticle(articleToRename.value.slug, {
      title: renameTitle.value.trim(),
      titleFr: renameTitleFr.value.trim() || null,
    });
    isRenameModalOpen.value = false;
    articleToRename.value = null;
    toast.add({
      color: "success",
      title: t("page.news.actions.renamed"),
    });
    await refresh();
  } catch (renameError) {
    reportError(renameError, t("page.news.actions.renameFailed"));
  } finally {
    isRenaming.value = false;
  }
};

const onDeleted = async () => {
  toast.add({
    color: "success",
    title: t("page.news.actions.deleted"),
  });
  await refresh();
};
</script>

<template>
  <NuxtLayout name="header">
    <template #breadcrumb>
      <SBreadcrumb :items="items" />
    </template>
    <template #action>
      <SButton
        icon="i-fluent-add-24-regular"
        :label="$t('page.news.create.title')"
        :to="localePath('/news/create')"
      />
    </template>
    <div class="flex size-full flex-col">
      <SErrorState
        v-if="status === 'error'"
        :message="getApiErrorMessage(error) ?? $t('common.loadFailed')"
        @retry="refresh()"
      />
      <ClientOnly v-else>
        <div class="flex flex-wrap items-center gap-2 border-b border-default px-4 py-2">
          <SInput
            v-model="searchInput"
            icon="i-lucide-search"
            class="w-full max-w-xs"
            autocomplete="off"
            spellcheck="false"
            :placeholder="$t('page.news.filters.search')"
            :aria-label="$t('page.news.filters.search')"
          />
          <SSelect
            v-model="statusFilter"
            :items="statusItems"
            class="w-40"
            :aria-label="$t('page.news.columns.status')"
          />
          <SSelect
            v-model="typeFilter"
            :items="typeItems"
            class="w-40"
            :aria-label="$t('page.news.columns.format')"
          />
        </div>
        <STable
          class="min-h-0 flex-1"
          :data="newsArticles"
          :columns="columns"
          :loading="status === 'pending'"
          sticky
          @select="selectRow"
        >
          <template #empty>
            {{ isFiltered ? $t("page.news.emptyFiltered") : $t("page.news.empty") }}
          </template>
          <template #status-cell="{ row }">
            <SBadge
              :color="row.original.isDraft ? 'neutral' : 'success'"
              :label="
                row.original.isDraft
                  ? $t('page.news.status.draft')
                  : $t('page.news.status.published')
              "
            />
          </template>
          <template #actions-cell="{ row }">
            <div class="flex justify-end" @click.stop @pointerdown.stop>
              <SDropdownMenu :items="articleActions(row.original)" align="end">
                <SButton
                  variant="tertiary"
                  size="sm"
                  icon="i-fluent-more-vertical-24-regular"
                  :aria-label="$t('page.news.actions.menu')"
                />
              </SDropdownMenu>
            </div>
          </template>
        </STable>
        <div
          v-if="total > limit"
          class="flex w-full flex-row items-center justify-between border-t border-default px-4 py-2"
        >
          <span class="text-sm text-muted">
            {{ t("page.news.articlesCount", { count: total }) }}
          </span>
          <SPagination
            :page="page"
            :total="total"
            :items-per-page="limit"
            @update:page="page = $event"
          />
        </div>
      </ClientOnly>

      <SModal
        v-model:open="isRenameModalOpen"
        :title="$t('page.news.actions.renameTitle')"
        :dismissible="!isRenaming"
      >
        <template #body>
          <div class="flex flex-col gap-4">
            <SFormField :label="$t('page.news.locale.titleEn')">
              <SInput
                v-model="renameTitle"
                class="w-full"
                autofocus
                autocomplete="off"
                spellcheck="false"
              />
            </SFormField>
            <SFormField
              :label="$t('page.news.locale.titleFr')"
              :hint="$t('page.news.locale.fallbackHint')"
            >
              <SInput
                v-model="renameTitleFr"
                class="w-full"
                autocomplete="off"
                spellcheck="false"
              />
            </SFormField>
          </div>
        </template>
        <template #footer>
          <SButton
            variant="secondary"
            :label="$t('common.cancel')"
            :disabled="isRenaming"
            @click="isRenameModalOpen = false"
          />
          <SButton
            :loading="isRenaming"
            :disabled="isRenaming"
            :label="$t('common.save')"
            @click="saveTitle"
          />
        </template>
      </SModal>

      <ConfirmDeleteModal
        v-model:target="articleToDelete"
        :title="$t('page.news.actions.delete')"
        :confirm-label="$t('page.news.actions.delete')"
        :message="
          (article) =>
            $t('page.news.actions.deleteConfirm', { title: article.title || article.titleFr })
        "
        :remove="(article) => deleteNewsArticle(article.slug)"
        @deleted="onDeleted"
      />
    </div>
  </NuxtLayout>
</template>
