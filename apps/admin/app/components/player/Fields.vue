<script lang="ts" setup>
const form = defineModel<{
  name: string;
  firstName: string;
  lastName: string;
  nationality: string;
  birthday: string;
  imageUrl: string;
}>({ required: true });

const { autofocus = false } = defineProps<{ autofocus?: boolean }>();
</script>

<template>
  <SFormField :label="$t('page.players.fields.name')" required>
    <SInput v-model="form.name" class="w-full" :autofocus="autofocus" />
  </SFormField>
  <SFormField :label="$t('page.players.fields.firstName')">
    <SInput v-model="form.firstName" class="w-full" />
  </SFormField>
  <SFormField :label="$t('page.players.fields.lastName')">
    <SInput v-model="form.lastName" class="w-full" />
  </SFormField>
  <SFormField :label="$t('page.players.fields.nationality')">
    <SInput v-model="form.nationality" class="w-full" />
  </SFormField>
  <SFormField :label="$t('page.players.fields.birthday')">
    <SInput v-model="form.birthday" type="date" class="w-full" />
  </SFormField>
  <SFormField :label="$t('page.players.fields.imageUrl')">
    <SInput v-model="form.imageUrl" class="w-full" />
  </SFormField>
</template>
