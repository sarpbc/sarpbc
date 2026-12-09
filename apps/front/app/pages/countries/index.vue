<script lang="ts" setup>
import type { TableColumn, TableSort } from "@sarpbc/design";
import { countryPath } from "@sarpbc/utils";

const { t, locale } = useI18n();
const { setPageSeo } = useSarpbcSeo();
const countryName = useCountryName();

const {
  data: countries,
  pending,
  error,
  refresh,
} = await useAsyncData("countries-index", () => getCountries(), {
  default: () => [],
});

type CountryRow = (typeof countries.value)[number] & { name: string };

const sort = ref<TableSort>({ desc: true, id: "players" });

const numberFormat = computed(() => new Intl.NumberFormat(locale.value));

const byName = (a: CountryRow, b: CountryRow) => a.name.localeCompare(b.name, locale.value);

const rows = computed(() => {
  const { desc, id } = sort.value;
  const direction = desc ? -1 : 1;
  const value = (row: CountryRow) => (id === "titles" ? row.titleCount : row.playerCount);

  return countries.value
    .map((country) => ({ ...country, name: countryName(country.code) }))
    .toSorted((a, b) =>
      id === "country"
        ? direction * byName(a, b)
        : direction * (value(a) - value(b)) || byName(a, b),
    );
});

const columns = computed<TableColumn<CountryRow>[]>(() => [
  {
    header: t("page.countries.index.columns.country"),
    id: "country",
    meta: { rowHeader: true },
  },
  {
    cell: ({ row }) => numberFormat.value.format(row.original.playerCount),
    header: t("page.countries.index.columns.players"),
    id: "players",
    meta: { align: "end" },
    sortDescFirst: true,
  },
  {
    cell: ({ row }) => numberFormat.value.format(row.original.titleCount),
    header: t("page.countries.index.columns.titles"),
    id: "titles",
    meta: { align: "end" },
    sortDescFirst: true,
  },
]);

setPageSeo({
  description: t("page.countries.index.description"),
  title: t("page.countries.index.seoTitle"),
});
</script>

<template>
  <div class="w-full flex flex-col gap-4">
    <HubPageHeader>
      <template #title>{{ t("page.countries.index.title") }}</template>
      <template v-if="countries.length" #meta>
        <span>{{ t("page.countries.index.total", { count: countries.length }) }}</span>
      </template>
    </HubPageHeader>

    <div>
      <HubCard v-if="pending && !countries.length" aria-live="polite">
        <span class="sr-only">{{ t("common.loading") }}</span>
        <HubListItem v-for="index in 6" :key="index">
          <div class="flex w-full min-w-0 items-center gap-3">
            <SSkeleton class="h-3 w-4" />
            <SSkeleton class="h-3 w-40" />
          </div>
        </HubListItem>
      </HubCard>

      <HubCard v-else-if="error" class="flex min-h-row-stack h-row-grid items-center">
        <SErrorState :message="t('page.countries.index.error')" @retry="refresh()" />
      </HubCard>

      <template v-else-if="rows.length">
        <HubCard>
          <STable
            v-model:sorting="sort"
            :caption="t('page.countries.index.title')"
            :columns="columns"
            :data="rows"
            :row-id="(row) => row.code"
          >
            <template #country-cell="{ row }">
              <span class="flex min-w-0 items-center gap-3">
                <span class="flex w-4 shrink-0 justify-center">
                  <FlagIcon :nationality="row.original.code" size="md" />
                </span>
                <SLink :to="$localePath(countryPath(row.original.code))" class="truncate">
                  {{ row.original.name }}
                </SLink>
              </span>
            </template>
          </STable>
        </HubCard>
        <p class="px-2 pt-2 text-xs text-muted text-pretty">
          {{ t("page.countries.index.titlesRule") }}
        </p>
      </template>

      <HubCard v-else class="flex min-h-row-stack h-row-grid items-center">
        <SEmptyState
          icon="i-fluent-globe-24-regular"
          :title="t('page.countries.index.empty')"
          :hint="t('page.countries.index.emptyHint')"
        />
      </HubCard>
    </div>
  </div>
</template>
