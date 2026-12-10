<script lang="ts" setup>
import { matchPath } from "@sarpbc/utils";
import type { ThemedLogo } from "@sarpbc/utils";
import type { TeamForm } from "~/types/matches";
import { shortTeamName } from "~/utils/short-team-name";

const { t } = useI18n();
const localePath = useLocalePath();

const {
  teamName,
  teamLogo = null,
  teamForm = null,
  concealed = false,
} = defineProps<{
  teamName: string;
  teamLogo?: ThemedLogo | null;
  teamForm?: TeamForm | null;
  concealed?: boolean;
}>();

const hasRecentMatches = computed(() => (teamForm?.recent.length ?? 0) > 0);
</script>

<template>
  <div class="flex h-full min-w-0 flex-col divide-y divide-separator">
    <HubListItem size="compact" class="min-w-0 shrink-0">
      <div class="flex w-full min-w-0 items-center justify-between gap-3 text-xs font-medium">
        <div class="flex min-w-0 items-center gap-2">
          <TeamImg :team-name="teamName" :logo="teamLogo" size="xs" />
          <h3 class="min-w-0 truncate text-default">{{ teamName }}</h3>
        </div>
        <span
          v-if="teamForm && hasRecentMatches && !concealed"
          class="shrink-0 text-muted tabular-nums"
        >
          {{
            t("page.match.detail.formRecord", {
              wins: teamForm.record.wins,
              losses: teamForm.record.losses,
            })
          }}
        </span>
      </div>
    </HubListItem>

    <HubListItem v-if="!hasRecentMatches" size="compact" class="min-w-0 shrink-0">
      <p class="min-w-0 truncate text-xs text-muted">
        {{ t("page.match.detail.formEmpty") }}
      </p>
    </HubListItem>

    <HubListItem
      v-for="recentMatch in teamForm?.recent ?? []"
      :key="recentMatch.id"
      size="compact"
      :to="localePath(matchPath(recentMatch.publicId, recentMatch.slug))"
      class="min-w-0"
    >
      <div class="flex w-full min-w-0 items-center justify-between gap-3 text-xs font-medium">
        <div class="flex min-w-0 items-center gap-2">
          <span
            v-if="recentMatch.outcome && !concealed"
            class="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-xs leading-none font-medium"
            :class="
              recentMatch.outcome === 'win'
                ? 'bg-green-solid text-green-contrast'
                : 'bg-red-solid text-red-contrast'
            "
          >
            {{
              recentMatch.outcome === "win"
                ? t("page.match.detail.win")
                : t("page.match.detail.loss")
            }}
          </span>
          <i18n-t
            keypath="page.match.detail.formVs"
            tag="span"
            scope="global"
            class="flex min-w-0 items-center gap-1.5 whitespace-pre text-muted"
          >
            <template #opponent>
              <span class="flex min-w-0 items-center gap-1.5">
                <TeamImg
                  :team-name="recentMatch.opponent.name"
                  :logo="recentMatch.opponent"
                  size="xs"
                />
                <span class="truncate">
                  {{
                    shortTeamName(recentMatch.opponent.name) || t("page.match.detail.unknownTeam")
                  }}
                </span>
              </span>
            </template>
          </i18n-t>
        </div>
        <SpoilerHidden v-if="concealed" :label="t('components.spoiler.resultHidden')" />
        <span v-else class="shrink-0 tabular-nums text-default">
          {{
            t("page.match.detail.formScore", {
              teamScore: recentMatch.score.team ?? "-",
              opponentScore: recentMatch.score.opponent ?? "-",
            })
          }}
        </span>
      </div>
    </HubListItem>
  </div>
</template>
