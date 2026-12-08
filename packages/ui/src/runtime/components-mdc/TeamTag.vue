<script setup lang="ts">
import type { Team } from "@sarpbc/types";
import {
  ACTIVE_ROSTER_LIMIT,
  selectActiveRosterPlayers,
  resolveThemedLogoUrl,
} from "@sarpbc/utils";
import { teamTagCache, useEntityTag } from "../composables/use-entity-tag";
import { useEntityTagLink } from "../composables/use-entity-tag-link";

const { slug } = defineProps<{
  slug: string;
  label: string;
}>();

const { t } = useI18n();
const { teamHref, playerHref, linkAttrs } = useEntityTagLink();

const {
  data: team,
  open,
  state,
} = useEntityTag(teamTagCache, slug, async () => {
  const response = await apiFetch<{ team: Team | null }>(`/team/slug/${encodeURIComponent(slug)}`);

  return response.team;
});

const href = computed(() => teamHref(slug));

const roster = computed(() => selectActiveRosterPlayers(team.value?.players ?? []));

const colorMode = useColorMode();
const logoSrc = computed(() => resolveThemedLogoUrl(team.value, colorMode.value));
</script>

<template>
  <SHoverCard v-model:open="open">
    <SLink :to="href" v-bind="linkAttrs" variant="accent" translate="no">
      {{ label }}
    </SLink>

    <template #content>
      <div v-if="state.status === 'pending'" class="flex w-72 flex-col" aria-busy="true">
        <div class="flex items-center gap-3 px-3 py-2">
          <SSkeleton class="size-10 shrink-0 rounded-none" />
          <SSkeleton class="h-4 w-32" />
        </div>
        <div class="grid grid-cols-3 border-t border-default">
          <div
            v-for="index in ACTIVE_ROSTER_LIMIT"
            :key="index"
            class="flex min-w-0 flex-col gap-2 border-r border-default p-2 last:border-r-0"
          >
            <SSkeleton class="aspect-3/2 w-full rounded-none" />
            <SSkeleton class="mx-auto h-4 w-12 rounded-none" />
          </div>
        </div>
      </div>

      <div v-else-if="state.status === 'error'" class="w-72 p-3 text-sm text-muted">
        {{ t("newsTag.error") }}
      </div>

      <div v-else-if="team" class="flex w-72 flex-col">
        <NuxtLink
          :to="href"
          v-bind="linkAttrs"
          class="flex min-w-0 items-center gap-3 px-3 py-2 text-highlighted transition-none hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
        >
          <div
            class="flex size-10 shrink-0 items-center justify-center"
            :class="{ 'bg-muted': !logoSrc }"
          >
            <img v-if="logoSrc" :src="logoSrc" alt="" class="size-full object-contain" />
            <Icon v-else name="i-fluent-people-team-24-regular" class="size-5 text-muted" />
          </div>
          <span class="flex-1 truncate font-medium" translate="no">
            {{ team.name }}
          </span>
          <Icon name="i-fluent-chevron-right-24-regular" class="size-4 shrink-0 text-muted" />
        </NuxtLink>

        <ul v-if="roster.length > 0" class="grid grid-cols-3 border-t border-default">
          <li
            v-for="rosterPlayer in roster"
            :key="rosterPlayer.id"
            class="min-w-0 border-r border-default last:border-r-0"
          >
            <NuxtLink
              :to="playerHref(rosterPlayer.slug)"
              v-bind="linkAttrs"
              class="flex h-full min-w-0 flex-col gap-2 p-2 text-muted transition-none hover:bg-elevated hover:text-highlighted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
            >
              <div
                class="flex aspect-3/2 w-full items-center justify-center overflow-hidden bg-muted"
              >
                <img
                  v-if="rosterPlayer.imageUrl"
                  :src="rosterPlayer.imageUrl"
                  alt=""
                  class="size-full object-cover"
                />
                <Icon v-else name="i-fluent-person-24-regular" class="size-5 text-muted" />
              </div>
              <span class="truncate text-center text-xs font-medium" translate="no">
                {{ rosterPlayer.name }}
              </span>
            </NuxtLink>
          </li>
        </ul>
      </div>
    </template>
  </SHoverCard>
</template>
