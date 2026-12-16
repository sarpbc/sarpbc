<script setup lang="ts">
import * as z from "zod";
import type { AppNotification } from "@sarpbc/types";
import type { MenuItem } from "@sarpbc/design";
import { isStaffUser } from "@sarpbc/utils";
import { commentPermalinkHash } from "~/utils/comment-permalink";

const { t, locale } = useI18n();
const { setPageSeo } = useSarpbcSeo();
const user = useUser();
const localePath = useLocalePath();
const posthog = usePostHog();
const toast = useToast();
const config = useRuntimeConfig();
const { refresh: refreshUnreadCount } = useUnreadNotificationCount();

if (!user.value) {
  navigateTo(localePath("/login"));
}

const isLoggingOut = ref(false);
const isMarkingRead = ref(false);
const isSavingUserName = ref(false);
const editOpen = ref(false);

const usernameSchema = z.object({
  userName: z
    .string()
    .trim()
    .min(1, t("page.profile.username.validation.minLength"))
    .max(100, t("page.profile.username.validation.maxLength")),
});

type UsernameSchema = z.output<typeof usernameSchema>;

const usernameState = reactive<UsernameSchema>({
  userName: user.value?.userName ?? "",
});

watch(
  () => user.value?.userName,
  (userName) => {
    if (userName && !isSavingUserName.value) {
      usernameState.userName = userName;
    }
  },
);

watch(editOpen, (isOpen) => {
  if (isOpen) {
    usernameState.userName = user.value?.userName ?? "";
  }
});

const adminHomeUrl = computed(() => config.public.adminUrl.replace(/\/$/u, ""));

const showStaffConsole = computed(() => isStaffUser(user.value));

const staffMode = useStaffMode();

const { data: notifications, refresh: refreshNotifications } = await useLazyAsyncData(
  "profile-notifications",
  () => getNotifications(30),
  { server: false },
);

const hasNotifications = computed(() => (notifications.value?.length ?? 0) > 0);

const unreadNotifications = computed(
  () => notifications.value?.filter((notification) => !notification.readAt) ?? [],
);

const notificationMessage = (notification: AppNotification) =>
  t("page.profile.notifications.replied", {
    target: notification.targetLabel,
    user: notification.reply.author.userName,
  });

const { errors: usernameErrors, markSubmitted: markUsernameSubmitted } = useFormErrors(
  usernameSchema,
  usernameState,
);

const saveUserName = async () => {
  if (isSavingUserName.value) {
    return;
  }

  markUsernameSubmitted();

  const parsed = usernameSchema.safeParse(usernameState);

  if (!parsed.success) {
    return;
  }

  isSavingUserName.value = true;

  try {
    const updated = await updateUserName(parsed.data.userName);
    user.value = updated;
    usernameState.userName = updated.userName;
    editOpen.value = false;
    toast.add({
      color: "success",
      title: t("page.profile.username.updated"),
    });
  } catch (error) {
    const { reason } = apiFailure(error, "updating username", { statuses: { 409: "taken" } });

    toast.add({
      color: "danger",
      title: t(`page.profile.username.${reason === "taken" ? "taken" : "updateFailed"}`),
    });
  } finally {
    isSavingUserName.value = false;
  }
};

const markAllRead = async () => {
  if (isMarkingRead.value || unreadNotifications.value.length === 0) {
    return;
  }

  isMarkingRead.value = true;

  try {
    await markNotificationsRead();
    await Promise.all([refreshNotifications(), refreshUnreadCount()]);
  } finally {
    isMarkingRead.value = false;
  }
};

const onNotificationClick = async (notification: AppNotification) => {
  if (notification.readAt) {
    return;
  }

  await markNotificationsRead([notification.id]);
  await Promise.all([refreshNotifications(), refreshUnreadCount()]);
};

const handleLogout = async () => {
  isLoggingOut.value = true;

  try {
    posthog?.capture("user_logged_out");
    await logout();
  } catch {
    toast.add({ color: "danger", title: t("page.profile.logoutFailed") });
  } finally {
    isLoggingOut.value = false;
    navigateTo(localePath("/"));
  }
};

const openStaffConsole = () => window.open(adminHomeUrl.value, "_blank", "noopener");

const accountMenu = computed(() => {
  const account: MenuItem[] = [
    {
      icon: "i-fluent-edit-24-regular",
      label: t("page.profile.editProfile"),
      onSelect: () => {
        editOpen.value = true;
      },
    },
  ];

  if (showStaffConsole.value) {
    account.push(
      {
        icon: "i-fluent-shield-24-regular",
        label: t("page.profile.staff"),
        onSelect: openStaffConsole,
      },
      {
        icon: staffMode.enabled.value
          ? "i-fluent-checkbox-checked-24-regular"
          : "i-fluent-checkbox-unchecked-24-regular",
        label: t("page.profile.staffMode.label"),
        onSelect: () => {
          staffMode.setEnabled(!staffMode.enabled.value);
        },
      },
    );
  }

  return [
    account,
    [
      {
        disabled: isLoggingOut.value,
        icon: "i-fluent-sign-out-24-regular",
        label: t("page.profile.logout"),
        onSelect: () => {
          void handleLogout();
        },
      },
    ],
  ];
});

setPageSeo({
  description: t("page.profile.description"),
  noIndex: true,
  title: `${t("page.profile.title")} | sarpbc.org`,
});
</script>

<template>
  <div class="flex w-full flex-col gap-8">
    <div v-if="user" class="flex items-center gap-4">
      <SAvatar :src="user.avatarUrl" :alt="user.userName" size="lg" class="[--size:3rem]" />
      <div class="min-w-0 flex-1">
        <h1 class="truncate text-xl font-medium tracking-tight text-highlighted" translate="no">
          {{ user.userName }}
        </h1>
        <p class="truncate text-sm text-muted" translate="no">{{ user.email }}</p>
      </div>
      <SDropdownMenu :items="accountMenu" align="end">
        <SButton
          variant="tertiary"
          size="sm"
          icon="i-fluent-more-horizontal-24-regular"
          class="justify-center pointer-coarse:size-10"
          sound="press"
          :aria-label="$t('page.profile.moreActions')"
          :loading="isLoggingOut"
        />
      </SDropdownMenu>
    </div>

    <section v-if="user" class="flex flex-col gap-2" aria-labelledby="profile-notifications">
      <div class="flex min-h-8 items-center gap-2">
        <h2 id="profile-notifications" class="text-sm font-medium text-highlighted">
          {{ $t("page.profile.notifications.title") }}
        </h2>
        <span v-if="unreadNotifications.length > 0" class="text-sm text-blue-text">
          {{ $t("page.profile.notifications.unread", unreadNotifications.length) }}
        </span>
        <SButton
          v-if="unreadNotifications.length > 0"
          variant="tertiary"
          size="sm"
          class="ml-auto"
          :label="$t('page.profile.notifications.markAllRead')"
          :loading="isMarkingRead"
          :disabled="isMarkingRead"
          @click="markAllRead"
        />
      </div>
      <ul
        v-if="hasNotifications"
        class="flex flex-col overflow-hidden rounded-control border border-default"
      >
        <li
          v-for="notification in notifications"
          :key="notification.id"
          class="border-t border-default first:border-t-0"
        >
          <SLink
            :to="`${localePath(notification.targetPath)}${commentPermalinkHash(notification.reply.id)}`"
            class="interactive-surface flex min-w-0 items-start gap-2.5 rounded-none px-3 py-2.5 text-sm"
            :class="
              notification.readAt
                ? 'text-default'
                : 'bg-elevated text-highlighted hover:bg-accented'
            "
            @click="onNotificationClick(notification)"
          >
            <SAvatar :src="null" :alt="notification.reply.author.userName" size="sm" />
            <span class="flex min-w-0 flex-1 flex-col gap-0.5">
              <span
                class="truncate"
                :class="{ 'font-medium': !notification.readAt }"
                translate="no"
              >
                {{ notificationMessage(notification) }}
              </span>
              <span class="truncate text-xs text-muted">{{ notification.reply.content }}</span>
            </span>
            <time
              :datetime="notification.createdAt"
              :title="longDateTimeFormatter(locale).format(new Date(notification.createdAt))"
              class="shrink-0 text-xs text-muted tabular-nums"
            >
              {{ shortDateTimeFormatter(locale).format(new Date(notification.createdAt)) }}
            </time>
          </SLink>
        </li>
      </ul>
      <p v-else class="text-sm text-muted">
        {{ $t("page.profile.notifications.empty") }}
      </p>
    </section>

    <SModal
      v-if="user"
      v-model:open="editOpen"
      :title="$t('page.profile.editProfile')"
      :dismissible="!isSavingUserName"
    >
      <template #body>
        <form id="edit-username-form" class="w-full" novalidate @submit.prevent="saveUserName">
          <SFormField
            :label="$t('page.profile.username.label')"
            :error="usernameErrors.userName"
            required
            class="w-full"
          >
            <SInput
              v-model="usernameState.userName"
              type="text"
              autocomplete="username"
              spellcheck="false"
              class="w-full"
              :disabled="isSavingUserName"
            />
          </SFormField>
        </form>
      </template>
      <template #footer>
        <SButton
          type="submit"
          form="edit-username-form"
          :loading="isSavingUserName"
          :disabled="isSavingUserName"
          :label="
            isSavingUserName ? $t('page.profile.username.saving') : $t('page.profile.username.save')
          "
        />
      </template>
    </SModal>
  </div>
</template>
