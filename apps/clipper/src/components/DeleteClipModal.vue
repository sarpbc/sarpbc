<script setup lang="ts">
import { Button as SButton, Modal as SModal } from "@sarpbc/design";
import { useI18n } from "vue-i18n";

const open = defineModel<boolean>("open", { required: true });

const emit = defineEmits<{ confirm: [] }>();

const { t } = useI18n();
</script>

<template>
  <SModal v-model:open="open" :title="t('clip.deleteTitle')" :description="t('clip.deleteHint')">
    <template v-if="$slots.default" #default>
      <slot />
    </template>
    <template #footer>
      <SButton variant="secondary" :label="t('clip.cancel')" @click="open = false" />
      <SButton danger :label="t('clip.delete')" @click="emit('confirm')" />
    </template>
  </SModal>
</template>
