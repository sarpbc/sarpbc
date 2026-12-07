<script lang="ts" setup>
const { t } = useI18n();

const user = useUser();
const { count: unreadCount } = useUnreadNotificationCount();
</script>

<template>
  <span
    v-if="user === undefined"
    aria-hidden="true"
    class="invisible text-lg md:text-sm font-medium md:font-normal"
  >
    {{ t("components.header.signin") }}
  </span>
  <SLink
    v-else-if="user === null"
    :to="$localePath('/login')"
    class="text-lg md:text-sm font-medium md:font-normal"
  >
    {{ t("components.header.signin") }}
  </SLink>
  <SLink
    v-else
    :to="$localePath('/profile')"
    class="flex min-w-0 items-center gap-1.5 text-lg md:text-sm font-medium md:font-normal"
  >
    <span class="truncate">{{ user.userName }}</span>
    <SBadge
      v-if="unreadCount > 0"
      color="danger"
      class="size-5 shrink-0 justify-center rounded-full p-0 text-xs tabular-nums"
      :aria-label="t('components.header.unreadNotifications', { count: unreadCount })"
    >
      {{ unreadCount > 9 ? "9+" : unreadCount }}
    </SBadge>
  </SLink>
</template>
