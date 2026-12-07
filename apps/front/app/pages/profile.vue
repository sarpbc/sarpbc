<script setup lang="ts">
import * as z from "zod";
import type { AppNotification } from "@sarpbc/types";
import type { MenuItem } from "@sarpbc/design";
import { getApiErrorMessage, isStaffUser } from "@sarpbc/utils";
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
    toast.add({
      color: "danger",
      title: getApiErrorMessage(error) ?? t("page.profile.username.updateFailed"),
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
  <div class="w-full flex flex-col gap-4">
    <HubPageHeader>
      <template #title>{{ $t("page.profile.title") }}</template>
    </HubPageHeader>

    <div v-if="user" class="flex w-full flex-col gap-3">
      <HubPanel>
        <div class="flex items-center gap-3 p-3">
          <SAvatar :src="user.avatarUrl" :alt="user.userName" size="lg" />
          <div class="min-w-0 flex-1">
            <p class="truncate text-base font-medium text-highlighted" translate="no">
              {{ user.userName }}
            </p>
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
      </HubPanel>

      <HubPanel>
        <template #title>
          <div class="flex min-w-0 items-center gap-2">
            <h2 class="truncate text-sm font-medium text-highlighted">
              {{ $t("page.profile.notifications.title") }}
            </h2>
            <SBadge
              v-if="unreadNotifications.length > 0"
              color="danger"
              class="size-5 shrink-0 justify-center rounded-full p-0 text-xs tabular-nums"
              :aria-label="
                $t('components.header.unreadNotifications', { count: unreadNotifications.length })
              "
            >
              {{ unreadNotifications.length > 9 ? "9+" : unreadNotifications.length }}
            </SBadge>
          </div>
        </template>
        <template #actions>
          <SButton
            v-if="unreadNotifications.length > 0"
            variant="tertiary"
            size="sm"
            :label="$t('page.profile.notifications.markAllRead')"
            :loading="isMarkingRead"
            :disabled="isMarkingRead"
            @click="markAllRead"
          />
        </template>
        <ul v-if="hasNotifications" class="flex flex-col">
          <li
            v-for="notification in notifications"
            :key="notification.id"
            class="border-t border-default first:border-t-0"
          >
            <SLink
              :to="`${localePath(notification.targetPath)}${commentPermalinkHash(notification.reply.id)}`"
              class="interactive-surface flex h-row-dense min-w-0 items-center gap-2.5 rounded-none px-3 text-sm"
              :class="notification.readAt ? 'text-default' : 'font-medium text-highlighted'"
              @click="onNotificationClick(notification)"
            >
              <span
                class="size-1.5 shrink-0 rounded-full"
                :class="notification.readAt ? undefined : 'bg-blue-solid'"
              />
              <span class="min-w-0 flex-1 truncate" translate="no">
                {{ notificationMessage(notification) }}
              </span>
              <time
                :datetime="notification.createdAt"
                :title="longDateTimeFormatter(locale).format(new Date(notification.createdAt))"
                class="shrink-0 text-xs font-normal text-muted tabular-nums"
              >
                {{ shortDateTimeFormatter(locale).format(new Date(notification.createdAt)) }}
              </time>
            </SLink>
          </li>
        </ul>
        <p v-else class="p-3 text-sm text-muted">
          {{ $t("page.profile.notifications.empty") }}
        </p>
      </HubPanel>
    </div>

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
