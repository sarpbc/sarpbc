<script setup lang="ts">
import { watchDebounced } from "@vueuse/core";
import type { Player, Team } from "@sarpbc/types";
import { resolveThemedLogoUrl } from "@sarpbc/utils";
import type { NewsEntityTagKind } from "@sarpbc/utils";

const { kind, open } = defineProps<{
  kind: NewsEntityTagKind;
  open: boolean;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  select: [payload: { slug: string; label: string }];
}>();

const { t } = useI18n();
const colorMode = useColorMode();
const reportError = useReportError();

const query = ref("");
const pending = ref(false);
const results = ref<(Player | Team)[]>([]);

const title = computed(() =>
  kind === "player"
    ? t("page.news.editor.picker.titlePlayer")
    : t("page.news.editor.picker.titleTeam"),
);

const placeholder = computed(() =>
  kind === "player"
    ? t("page.news.editor.picker.placeholderPlayer")
    : t("page.news.editor.picker.placeholderTeam"),
);

const runSearch = async (searchQuery: string) => {
  const trimmed = searchQuery.trim();

  if (!trimmed) {
    results.value = [];

    return;
  }

  pending.value = true;

  try {
    results.value = kind === "player" ? await searchPlayers(trimmed) : await searchTeams(trimmed);
  } catch (searchError) {
    results.value = [];
    reportError(searchError);
  } finally {
    pending.value = false;
  }
};

watch(
  () => open,
  (isOpen) => {
    if (isOpen) {
      query.value = "";
      results.value = [];
    }
  },
);

watchDebounced(query, runSearch, { debounce: SEARCH_DEBOUNCE_MS });

const onSelect = (item: Player | Team) => {
  emit("update:open", false);
  emit("select", { label: item.name, slug: item.slug });
};

const close = () => {
  emit("update:open", false);
};

const itemLogoSrc = (item: Player | Team) => {
  if (kind === "team") {
    return resolveThemedLogoUrl(item, colorMode.value);
  }

  return item.imageUrl ?? undefined;
};
</script>

<template>
  <SModal
    :open="open"
    :title="title"
    :dismissible="!pending"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="flex flex-col gap-4">
        <SInput
          v-model="query"
          :placeholder="placeholder"
          autofocus
          icon="i-lucide-search"
          :loading="pending"
        />

        <SScrollArea v-if="results.length > 0" class="max-h-72">
          <ul class="flex flex-col gap-1">
            <li v-for="item in results" :key="item.id">
              <SButton
                variant="tertiary"
                class="w-full justify-start gap-3"
                @click="onSelect(item)"
              >
                <SAvatar
                  :src="itemLogoSrc(item)"
                  :alt="item.name"
                  size="sm"
                  :icon="
                    kind === 'team'
                      ? 'i-fluent-people-team-24-regular'
                      : 'i-fluent-person-24-regular'
                  "
                />
                <span class="truncate" translate="no">{{ item.name }}</span>
              </SButton>
            </li>
          </ul>
        </SScrollArea>

        <p v-else-if="query.trim() && !pending" class="text-sm text-muted">
          {{ t("page.news.editor.picker.empty") }}
        </p>
      </div>
    </template>

    <template #footer>
      <SButton variant="secondary" :label="t('common.cancel')" @click="close" />
    </template>
  </SModal>
</template>
