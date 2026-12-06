<script lang="ts" setup>
const form = defineModel<{ name: string; location: string; imageUrl: string }>({ required: true });

const { autofocus = false } = defineProps<{ autofocus?: boolean }>();
</script>

<template>
  <SFormField :label="$t('page.teams.fields.name')" required>
    <SInput v-model="form.name" class="w-full" :autofocus="autofocus" />
  </SFormField>
  <SFormField :label="$t('page.teams.fields.location')">
    <SInput v-model="form.location" class="w-full" />
  </SFormField>
  <SFormField :label="$t('page.teams.fields.imageUrl')">
    <SInput v-model="form.imageUrl" class="w-full" />
  </SFormField>
</template>
