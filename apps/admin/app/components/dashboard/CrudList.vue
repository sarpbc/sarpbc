<script setup lang="ts" generic="T extends { id: string }, I">
import type { TableColumn, TableRow } from "@sarpbc/design";
import { getApiErrorMessage } from "@sarpbc/utils";
import type { VNode } from "vue";

const {
  prefix,
  load,
  create,
  update = null,
  remove,
} = defineProps<{
  prefix: string;
  columns: TableColumn<T>[];
  load: () => Promise<T[]>;
  create: (input: I) => Promise<{ id: string }>;
  update?: ((id: string, input: I) => Promise<{ id: string }>) | null;
  remove: (item: T) => Promise<void>;
  deleteMessage: (item: T) => string;
}>();

const slots = defineSlots<
  Record<`${string}-cell`, (props: { row: TableRow<T> }) => VNode[]> & {
    form: (props: {
      editing: T | null;
      submitLabel: string;
      loading: boolean;
      submit: (input: I) => Promise<void>;
    }) => VNode[];
  }
>();

const { t } = useI18n();
const toast = useToast();
const reportError = useReportError();

const {
  status,
  data: rows,
  refresh,
  error,
} = useLazyAsyncData(`admin-${prefix}`, load, {
  default: () => [],
  server: false,
});

const cellSlots = Object.keys(slots).filter((name): name is `${string}-cell` =>
  name.endsWith("-cell"),
);

const isFormOpen = ref(false);
const isSaving = ref(false);
const editing = shallowRef<T | null>(null);
const toDelete = ref<T | null>(null);
const mode = computed(() => (editing.value ? "edit" : "create"));

const openForm = (item: T | null) => {
  editing.value = item;
  isFormOpen.value = true;
};

const save = async (input: I) => {
  isSaving.value = true;
  const current = editing.value;

  try {
    await (current && update ? update(current.id, input) : create(input));
    isFormOpen.value = false;
    toast.add({
      color: "success",
      title: t(current ? `${prefix}.edit.saved` : `${prefix}.create.success`),
    });
    await refresh();
  } catch (saveError) {
    reportError(saveError, t(`${prefix}.${current ? "edit" : "create"}.failed`));
  } finally {
    isSaving.value = false;
  }
};
</script>

<template>
  <NuxtLayout name="header">
    <template #breadcrumb>
      <SBreadcrumb :items="[{ label: t(`${prefix}.title`) }]" />
    </template>
    <template #action>
      <SButton
        icon="i-fluent-add-24-regular"
        :label="t(`${prefix}.create.button`)"
        @click="openForm(null)"
      />
    </template>

    <DashboardContent>
      <div class="flex flex-col gap-4">
        <p class="text-sm text-muted">{{ t(`${prefix}.description`) }}</p>

        <p v-if="status === 'pending'" class="text-sm text-muted">
          {{ t(`${prefix}.loading`) }}
        </p>

        <SErrorState
          v-else-if="status === 'error'"
          :message="getApiErrorMessage(error) ?? t(`${prefix}.loadError`)"
          @retry="refresh()"
        />

        <div
          v-else-if="rows.length === 0"
          class="flex flex-col items-start gap-4 rounded-lg border border-default p-6"
        >
          <div class="flex flex-col gap-2">
            <h2 class="text-lg font-semibold">{{ t(`${prefix}.empty.title`) }}</h2>
            <p class="text-sm text-muted">{{ t(`${prefix}.empty.description`) }}</p>
          </div>
          <SButton
            icon="i-fluent-add-24-regular"
            :label="t(`${prefix}.create.button`)"
            @click="openForm(null)"
          />
        </div>

        <ClientOnly v-else>
          <STable :data="rows" :columns="columns" sticky>
            <template v-for="name in cellSlots" #[name]="{ row }">
              <slot :name="name" :row="row" />
            </template>
            <template #actions-cell="{ row }">
              <div :class="update ? 'flex justify-end gap-1' : 'contents'">
                <SButton
                  v-if="update"
                  variant="tertiary"
                  size="sm"
                  icon="i-fluent-edit-24-regular"
                  :aria-label="t(`${prefix}.edit.title`)"
                  @click="openForm(row.original)"
                />
                <SButton
                  variant="tertiary"
                  danger
                  size="sm"
                  icon="i-fluent-delete-24-regular"
                  :aria-label="t(`${prefix}.delete.title`)"
                  @click="toDelete = row.original"
                />
              </div>
            </template>
          </STable>
        </ClientOnly>
      </div>
    </DashboardContent>

    <SModal
      v-model:open="isFormOpen"
      :title="t(`${prefix}.${mode}.title`)"
      :description="update ? t(`${prefix}.form.description`) : undefined"
      :dismissible="!isSaving"
    >
      <template #body>
        <slot
          name="form"
          :editing="editing"
          :submit-label="t(`${prefix}.${mode}.submit`)"
          :loading="isSaving"
          :submit="save"
        />
      </template>
    </SModal>

    <ConfirmDeleteModal
      v-model:target="toDelete"
      :title="t(`${prefix}.delete.title`)"
      :confirm-label="t(`${prefix}.delete.confirmButton`)"
      :message="deleteMessage"
      :remove="remove"
      @deleted="refresh()"
    />
  </NuxtLayout>
</template>
