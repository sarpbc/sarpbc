<script lang="ts" setup>
import type { TableColumn } from "@sarpbc/design";
import type { RosterProposal, StreamInput, Viewership } from "@sarpbc/types";
import { getApiErrorMessage, hasPermission, parseLocale, requiredPermission } from "@sarpbc/utils";

interface ProposalRow {
  key: string;
  label: string;
  value: string;
}

type ReviewAction = "approve" | "reject";

type Change = RosterProposal["change"];

type ChangeOf = { [K in Change["kind"]]: Extract<Change, { kind: K }> };

type RowBuilders = { [K in keyof ChangeOf]?: (change: ChangeOf[K]) => ProposalRow[] };

const { t, locale } = useI18n();
const localePath = useLocalePath();
const toast = useToast();
const reportError = useReportError();
const user = useUser();

const dateFormatter = useDateFormatter({ dateStyle: "medium", timeStyle: "short" });

const DELETION_KINDS = new Set<Change["kind"]>([
  "delete_match",
  "delete_team",
  "delete_tournament",
  "delete_event",
]);

const isDeletion = ({ change }: RosterProposal) => DELETION_KINDS.has(change.kind);

const canReview = (proposal: RosterProposal) =>
  hasPermission(user.value, requiredPermission(proposal.change));

const { status, data, error, refresh } = await useLazyAsyncData(
  "admin-roster-proposals",
  () => getPendingRosterProposals(),
  { server: false },
);

const proposals = computed(() => data.value?.proposals ?? []);

const nameOf = (id: string) => data.value?.names[id] ?? id;

const namesOf = (ids: string[]) => ids.map(nameOf).join(", ");

const proposerName = ({ proposedById }: RosterProposal) =>
  proposedById === null ? t("page.proposals.pandascoreSync") : nameOf(proposedById);

const formatNumber = (value: number, options?: Intl.NumberFormatOptions) =>
  new Intl.NumberFormat(parseLocale(locale.value), options).format(value);

const formatConfidence = (confidence: number) =>
  formatNumber(confidence, { maximumFractionDigits: 0, style: "percent" });

const formatAmount = (amount: number, currency: string) =>
  formatNumber(amount, { currency, maximumFractionDigits: 0, style: "currency" });

const formatValue = (key: string, value: string | boolean | null) => {
  if (value === null) {
    return t("page.proposals.values.ongoing");
  }

  if (value === true || value === false) {
    return t(`page.proposals.values.${value ? "yes" : "no"}`);
  }

  switch (key) {
    case "status": {
      return t(`page.proposals.playerStatus.${value}`);
    }

    case "contractRole": {
      return t(`common.contractRole.${value}`);
    }

    case "variant": {
      return t(`page.proposals.logoVariants.${value}`);
    }

    case "awardType": {
      return t(`page.tournaments.awards.types.${value}`);
    }

    default: {
      return nameOf(value);
    }
  }
};

const field = (key: string, value: string, label = t(`page.proposals.fields.${key}`)) =>
  ({ key, label, value }) satisfies ProposalRow;

const named = (key: string, id: string) => field(key, nameOf(id));

const optional = (key: string, value: string | null | undefined, label?: string) =>
  value ? [field(key, value, label)] : [];

const orEmpty = (rows: ProposalRow[], empty: ProposalRow) => (rows.length === 0 ? [empty] : rows);

const streamRows = (targetKey: string, targetId: string, streams: StreamInput[]) => [
  named(targetKey, targetId),
  ...orEmpty(
    streams.map((stream, index) =>
      field(
        `stream-${index}`,
        [
          stream.url,
          stream.language,
          t(`page.tournaments.streams.kinds.${stream.kind}`),
          ...(stream.channel ? [stream.channel] : []),
        ].join(" · "),
        t("page.proposals.fields.stream", { number: index + 1 }),
      ),
    ),
    field("streams", t("page.proposals.values.noStreams")),
  ),
];

const viewershipRows = (targetKey: string, targetId: string, viewership: Viewership) => {
  const label = (key: string) => t(`page.tournaments.viewership.${key}`);

  return [
    named(targetKey, targetId),
    field("peakViewers", formatNumber(viewership.peakViewers), label("peakViewers")),
    ...optional(
      "averageViewers",
      viewership.averageViewers === null ? null : formatNumber(viewership.averageViewers),
      label("averageViewers"),
    ),
    field("scope", t(`page.tournaments.viewership.scopes.${viewership.scope}`), label("scope")),
    ...optional(
      "measuredAt",
      viewership.measuredAt === null
        ? null
        : dateFormatter.value.format(new Date(viewership.measuredAt)),
      label("measuredAt"),
    ),
    field("sourceName", viewership.sourceName, label("sourceName")),
  ];
};

const deletionRows = (change: ChangeOf["delete_tournament" | "delete_event"]) => [
  change.kind === "delete_tournament"
    ? named("tournamentId", change.tournamentId)
    : named("eventId", change.eventId),
  field("reason", change.reason),
  ...Object.entries(change.summary).flatMap(([key, count]) =>
    optional(key, count > 0 ? String(count) : null, t(`page.tournaments.deletion.summary.${key}`)),
  ),
];

const aliasRows = ({ alias, teamId }: ChangeOf["add_team_alias" | "update_team_alias"]) => [
  named("teamId", teamId),
  field("aliasName", alias.name),
  field("aliasFrom", alias.from),
  field("aliasTo", alias.to ?? t("page.proposals.values.ongoing")),
  ...optional("aliasLogoUrl", alias.logoUrl, t("page.proposals.fields.imageUrl")),
  ...optional("aliasPandascoreId", alias.pandascoreId?.toString()),
];

const rowBuilders: RowBuilders = {
  add_team_alias: aliasRows,
  award_season_player: (change) => [
    named("seasonId", change.seasonId),
    named("playerId", change.playerId),
    field("awardType", t(`page.seasons.awards.types.${change.awardType}`)),
    ...optional("region", change.region),
    ...optional("presentedBy", change.presentedBy),
  ],
  delete_event: deletionRows,
  delete_tournament: deletionRows,
  link_pandascore: (change) => [
    field("pandascoreName", change.pandascoreName),
    field("pandascoreId", String(change.pandascoreId)),
    field("confidence", formatConfidence(change.confidence)),
    ...optional(
      "otherCandidates",
      (change.candidates ?? [])
        .filter(({ tournamentId }) => tournamentId !== change.tournamentId)
        .map(({ tournamentId, confidence }) =>
          t("page.proposals.values.candidate", {
            confidence: formatConfidence(confidence),
            name: nameOf(tournamentId),
          }),
        )
        .join(", "),
    ),
  ],
  set_circuit_stage_scale: (change) => [
    named("circuitId", change.circuitId),
    named("tournamentId", change.tournamentId),
    ...change.scale.map((tier) =>
      field(
        `tier-${tier.from}`,
        `${tier.from === tier.to ? tier.from : `${tier.from}–${tier.to}`}: ${tier.points}`,
        t("page.proposals.fields.tier", { number: tier.from }),
      ),
    ),
    field("worldwide", formatValue("worldwide", change.worldwide === true)),
    ...optional(
      "regionTeamIds",
      namesOf(change.regionTeamIds ?? []),
      t("page.proposals.fields.regionTeams"),
    ),
    ...(change.finishes ?? []).map((finish) =>
      field(
        `finish-${finish.teamId}`,
        nameOf(finish.teamId),
        t("page.proposals.fields.finish", { placement: finish.placement }),
      ),
    ),
  ],
  set_event_streams: (change) => streamRows("eventId", change.eventId, change.streams),
  set_event_viewership: (change) => viewershipRows("eventId", change.eventId, change.viewership),
  set_match_lineups: (change) => [
    named("matchId", change.matchId),
    ...orEmpty(
      change.lineups.flatMap((lineup, index) =>
        optional(
          `lineup-${lineup.participantId}`,
          namesOf(lineup.playerIds),
          t("page.proposals.fields.side", { number: index + 1 }),
        ),
      ),
      field("lineups", t("page.proposals.values.noLineups")),
    ),
  ],
  set_match_streams: (change) => streamRows("matchId", change.matchId, change.streams),
  set_match_viewership: (change) => viewershipRows("matchId", change.matchId, change.viewership),
  set_tournament_prizes: (change) => [
    named("tournamentId", change.tournamentId),
    ...orEmpty(
      change.prizes.map((prize) =>
        field(
          `prize-${prize.teamId}`,
          [
            nameOf(prize.teamId),
            formatAmount(prize.amount, prize.currency),
            ...(prize.playerIds.length > 0 ? [namesOf(prize.playerIds)] : []),
          ].join(" · "),
          t("page.proposals.fields.placement", { placement: prize.placement }, prize.placement),
        ),
      ),
      field("prizes", t("page.proposals.values.noPrizes")),
    ),
  ],
  set_tournament_roster: (change) => [
    named("tournamentId", change.tournamentId),
    named("teamId", change.teamId),
    field("playerIds", namesOf(change.playerIds)),
  ],
  set_tournament_streams: (change) =>
    streamRows("tournamentId", change.tournamentId, change.streams),
  update_tournament_prize: ({ patch, teamId, tournamentId }) => {
    const prizeField = (key: string, value: string | undefined, label = key) =>
      optional(key, value, t(`page.tournaments.prizes.${label}`));

    return [
      named("tournamentId", tournamentId),
      named("teamId", teamId),
      ...orEmpty(
        [
          ...prizeField("placement", patch.placement?.toString()),
          ...prizeField(
            "amount",
            patch.amount === undefined || patch.currency === undefined
              ? patch.amount?.toString()
              : formatAmount(patch.amount, patch.currency),
          ),
          ...prizeField("currency", patch.currency),
          ...prizeField(
            "playerIds",
            patch.playerIds && (namesOf(patch.playerIds) || t("page.proposals.values.noPlayers")),
            "players",
          ),
        ],
        field("patch", t("page.proposals.values.sourceOnly"), t("page.proposals.fields.prizes")),
      ),
    ];
  },
};

const buildRows = <K extends keyof ChangeOf>(kind: K, change: ChangeOf[K]) =>
  rowBuilders[kind]?.(change);

const fieldRows = (change: Change) => {
  const shown =
    change.kind === "create_contract" ? { ...change, endDate: change.endDate ?? null } : change;

  const fields: [string, string | boolean | null | undefined][] = Object.entries(shown);

  return fields.flatMap(([key, value]) =>
    ["kind", "logoKey", "logoUrl"].includes(key) || value === undefined
      ? []
      : [field(key, formatValue(key, value))],
  );
};

const changeRows = ({ change }: RosterProposal) =>
  buildRows(change.kind, change) ?? fieldRows(change);

const logoBackgrounds = [
  { class: "bg-white", key: "light" },
  { class: "bg-neutral-950", key: "dark" },
] as const;

const columns: TableColumn<RosterProposal>[] = [
  { header: t("page.proposals.columns.kind"), id: "kind" },
  { header: t("page.proposals.columns.change"), id: "change" },
  { header: t("page.proposals.columns.proposedBy"), id: "proposedBy" },
  { header: t("page.proposals.columns.createdAt"), id: "createdAt" },
  { header: "", id: "actions", meta: { align: "end" } },
];

const reviewingIds = ref(new Set<string>());
const selectedIds = ref<string[]>([]);
const bulkAction = ref<ReviewAction | null>(null);

const isReviewing = (proposal: RosterProposal) => reviewingIds.value.has(proposal.id);

const isSelectable = (proposal: RosterProposal) => canReview(proposal) && !isReviewing(proposal);

const selectable = computed(() => proposals.value.filter(isSelectable));

const selected = computed(() =>
  selectable.value.filter((proposal) => selectedIds.value.includes(proposal.id)),
);

const unselect = (id: string) => {
  selectedIds.value = selectedIds.value.filter((selectedId) => selectedId !== id);
};

const reviewOne = async (proposal: RosterProposal, action: ReviewAction) => {
  reviewingIds.value.add(proposal.id);
  unselect(proposal.id);

  try {
    await reviewRosterProposal(proposal.id, action);

    if (data.value) {
      data.value = {
        ...data.value,
        proposals: data.value.proposals.filter(({ id }) => id !== proposal.id),
      };
    }

    return true;
  } catch (reviewError) {
    reportError(reviewError, t("page.proposals.messages.reviewError"));

    return false;
  } finally {
    reviewingIds.value.delete(proposal.id);
  }
};

const review = async (proposal: RosterProposal, action: ReviewAction) => {
  if (!isReviewing(proposal)) {
    await reviewOne(proposal, action);
  }
};

// WARNING: review sequentially, oldest first: a proposal may depend on an earlier one (a new team, then its contract).
const reviewSelected = async (action: ReviewAction) => {
  if (bulkAction.value !== null) {
    return;
  }

  bulkAction.value = action;
  const batch = selected.value;
  let reviewed = 0;

  for (const proposal of batch) {
    reviewingIds.value.add(proposal.id);
  }

  try {
    for (const proposal of batch) {
      // oxlint-disable-next-line no-await-in-loop -- order matters, see above
      if (await reviewOne(proposal, action)) {
        reviewed += 1;
      }
    }
  } finally {
    bulkAction.value = null;
  }

  if (reviewed > 0) {
    toast.add({
      color: "success",
      title: t(
        `page.proposals.messages.${action === "approve" ? "bulkApproved" : "bulkRejected"}`,
        { count: reviewed },
        reviewed,
      ),
    });
  }
};
</script>

<template>
  <NuxtLayout name="header">
    <template #breadcrumb>
      <SBreadcrumb :items="[{ label: t('page.proposals.title') }]" />
    </template>

    <DashboardContent>
      <div class="flex flex-col gap-4">
        <p class="text-sm text-muted">
          {{ $t("page.proposals.subtitle") }}
        </p>

        <SErrorState
          v-if="status === 'error'"
          :message="getApiErrorMessage(error) ?? $t('page.proposals.loadError')"
          @retry="refresh()"
        />

        <ClientOnly v-else>
          <div
            v-if="selectable.length > 0"
            class="flex flex-row flex-wrap items-center justify-end gap-2"
          >
            <span class="text-sm text-muted tabular-nums">
              {{ $t("page.proposals.selectedCount", { count: selected.length }, selected.length) }}
            </span>
            <SButton
              icon="i-fluent-checkmark-24-regular"
              size="sm"
              :label="$t('page.proposals.approveSelected')"
              :loading="bulkAction === 'approve'"
              :disabled="selected.length === 0 || bulkAction !== null"
              @click="reviewSelected('approve')"
            />
            <SButton
              variant="tertiary"
              size="sm"
              :label="$t('page.proposals.rejectSelected')"
              :loading="bulkAction === 'reject'"
              :disabled="selected.length === 0 || bulkAction !== null"
              @click="reviewSelected('reject')"
            />
          </div>

          <STable
            v-model:selection="selectedIds"
            :data="proposals"
            :row-id="(proposal) => proposal.id"
            :can-check="isSelectable"
            :columns="columns"
            :caption="$t('page.proposals.title')"
            :loading="status === 'pending'"
            sticky
          >
            <template #empty>
              {{ $t("page.proposals.empty") }}
            </template>

            <template #kind-cell="{ row }">
              <SBadge :color="isDeletion(row.original) ? 'danger' : 'info'">
                {{ $t(`page.proposals.kinds.${row.original.change.kind}`) }}
              </SBadge>
            </template>

            <template #change-cell="{ row }">
              <div class="flex min-w-80 flex-col gap-2 py-2 whitespace-normal text-default">
                <dl class="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
                  <template v-if="row.original.change.kind === 'link_pandascore'">
                    <dt class="text-muted">{{ $t("page.proposals.fields.candidate") }}</dt>
                    <dd class="break-all">
                      <SLink
                        :to="localePath(`/tournaments/${row.original.change.tournamentId}`)"
                        translate="no"
                      >
                        {{ nameOf(row.original.change.tournamentId) }}
                      </SLink>
                    </dd>
                  </template>
                  <template v-for="field in changeRows(row.original)" :key="field.key">
                    <dt class="text-muted">{{ field.label }}</dt>
                    <dd class="break-all" translate="no">{{ field.value }}</dd>
                  </template>
                  <template v-if="row.original.change.kind === 'upload_team_logo'">
                    <dt class="sr-only">{{ $t("page.proposals.kinds.upload_team_logo") }}</dt>
                    <dd class="col-span-2 flex flex-row flex-wrap gap-3 py-1">
                      <figure
                        v-for="background in logoBackgrounds"
                        :key="background.key"
                        class="flex flex-col items-center gap-1"
                      >
                        <div
                          :class="[
                            background.class,
                            'flex size-24 items-center justify-center rounded-md border border-default p-2',
                          ]"
                        >
                          <img
                            :src="row.original.change.logoUrl"
                            :alt="$t('page.proposals.logoPreview.alt')"
                            class="max-h-full max-w-full object-contain"
                          />
                        </div>
                        <figcaption class="text-xs text-muted">
                          {{ $t(`page.proposals.logoPreview.${background.key}`) }}
                        </figcaption>
                      </figure>
                    </dd>
                  </template>
                  <template v-if="row.original.sourceUrl">
                    <dt class="text-muted">{{ $t("page.proposals.fields.sourceUrl") }}</dt>
                    <dd class="break-all">
                      <SLink
                        variant="secondary"
                        :to="row.original.sourceUrl"
                        external
                        target="_blank"
                      >
                        {{ row.original.sourceUrl }}
                      </SLink>
                    </dd>
                  </template>
                </dl>
                <p v-if="isDeletion(row.original)" class="text-error">
                  {{ $t(`page.proposals.deletionWarning.${row.original.change.kind}`) }}
                </p>
              </div>
            </template>

            <template #proposedBy-cell="{ row }">
              <span translate="no">{{ proposerName(row.original) }}</span>
            </template>

            <template #createdAt-cell="{ row }">
              <span class="tabular-nums">{{
                dateFormatter.format(new Date(row.original.createdAt))
              }}</span>
            </template>

            <template #actions-cell="{ row }">
              <div v-if="canReview(row.original)" class="flex flex-row justify-end gap-1">
                <SButton
                  icon="i-fluent-checkmark-24-regular"
                  size="sm"
                  :label="$t('page.proposals.approve')"
                  :loading="isReviewing(row.original)"
                  :disabled="isReviewing(row.original)"
                  @click="review(row.original, 'approve')"
                />
                <SButton
                  variant="tertiary"
                  size="sm"
                  :label="$t('page.proposals.reject')"
                  :disabled="isReviewing(row.original)"
                  @click="review(row.original, 'reject')"
                />
              </div>
            </template>
          </STable>
        </ClientOnly>
      </div>
    </DashboardContent>
  </NuxtLayout>
</template>
