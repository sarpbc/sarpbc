<script setup lang="ts">
definePageMeta({ editorial: true });

const { open } = useCookieConsent();
const { t } = useI18n();
</script>

<template>
  <LegalDoc slug="cookie-policy">
    <template #actions>
      <SButton variant="secondary" @click="open">
        {{ t("components.cookiePopup.manage") }}
      </SButton>
    </template>
  </LegalDoc>
</template>
