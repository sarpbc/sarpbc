<script setup lang="ts">
import type { Player } from "@sarpbc/types";
import { resolveThemedLogoUrl } from "@sarpbc/utils";
import { playerTagCache, useEntityTag } from "../composables/use-entity-tag";
import { useEntityTagLink } from "../composables/use-entity-tag-link";

const { slug } = defineProps<{
  slug: string;
  label: string;
}>();

const { t } = useI18n();
const { playerHref, teamHref, linkAttrs } = useEntityTagLink();

const {
  data: player,
  open,
  state,
} = useEntityTag(playerTagCache, slug, async () => {
  const response = await apiFetch<{ player: Player | null }>(
    `/player/slug/${encodeURIComponent(slug)}`,
  );

  return response.player;
});

const href = computed(() => playerHref(slug));

const colorMode = useColorMode();
const teamLogoSrc = computed(() => resolveThemedLogoUrl(player.value?.team, colorMode.value));

const fullName = computed(() =>
  [player.value?.firstName, player.value?.lastName].filter(Boolean).join(" "),
);
</script>

<template>
  <SHoverCard v-model:open="open">
    <SLink :to="href" v-bind="linkAttrs" variant="secondary" translate="no">
      {{ label }}
    </SLink>

    <template #content>
      <div v-if="state.status === 'pending'" class="flex w-72 flex-col" aria-busy="true">
        <div class="flex items-center gap-3 p-3">
          <SSkeleton class="size-16 shrink-0 rounded-none" />
          <div class="flex min-w-0 flex-1 flex-col gap-1.5">
            <SSkeleton class="h-4 w-24" />
            <SSkeleton class="h-3 w-32" />
          </div>
        </div>
        <div class="flex h-row items-center gap-2 border-t border-default px-3">
          <SSkeleton class="size-5 shrink-0 rounded-none" />
          <SSkeleton class="h-3 w-28" />
        </div>
        <div class="flex h-row items-center border-t border-default px-3">
          <SSkeleton class="h-3 w-24" />
        </div>
      </div>

      <div v-else-if="state.status === 'error'" class="w-72 p-3 text-sm text-muted">
        {{ t("newsTag.error") }}
      </div>

      <div v-else-if="player" class="flex w-72 flex-col">
        <div class="flex items-center gap-3 p-3">
          <div
            class="flex size-16 shrink-0 items-center justify-center overflow-hidden bg-elevated"
          >
            <img
              v-if="player.imageUrl"
              :src="player.imageUrl"
              alt=""
              class="size-full object-cover"
            />
            <Icon v-else name="i-fluent-person-24-regular" class="size-6 text-muted" />
          </div>
          <div class="min-w-0 flex-1">
            <p class="truncate font-medium text-highlighted" translate="no">
              {{ player.name }}
            </p>
            <p v-if="fullName" class="truncate text-sm text-muted" translate="no">
              {{ fullName }}
            </p>
          </div>
        </div>

        <NuxtLink
          v-if="player.team"
          :to="teamHref(player.team.slug)"
          v-bind="linkAttrs"
          class="flex h-row min-w-0 items-center gap-2 border-t border-default px-3 text-muted transition-none hover:bg-elevated hover:text-highlighted"
        >
          <img
            v-if="teamLogoSrc"
            :src="teamLogoSrc"
            alt=""
            class="size-5 shrink-0 object-contain"
          />
          <Icon v-else name="i-fluent-people-team-24-regular" class="size-5 shrink-0" />
          <span class="truncate text-sm" translate="no">{{ player.team.name }}</span>
        </NuxtLink>
        <p v-else class="flex h-row items-center border-t border-default px-3 text-sm text-muted">
          {{ t("newsTag.noTeam") }}
        </p>

        <NuxtLink
          :to="href"
          v-bind="linkAttrs"
          class="flex h-row items-center justify-between gap-2 border-t border-default px-3 text-sm font-medium text-muted transition-none hover:bg-elevated hover:text-highlighted"
        >
          {{ t("newsTag.viewProfile") }}
          <Icon name="i-fluent-chevron-right-24-regular" class="size-4 shrink-0" />
        </NuxtLink>
      </div>
    </template>
  </SHoverCard>
</template>
