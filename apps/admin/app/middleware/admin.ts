import { isStaffUser } from "@sarpbc/utils";
import { canAccessRoute } from "~/utils/admin-sections";

export default defineNuxtRouteMiddleware(async (to) => {
  const baseName = useRouteBaseName()(to);

  if (baseName === "login") {
    return;
  }

  const user = useUser();
  const localePath = useLocalePath();

  if (!isStaffUser(user.value)) {
    return await navigateTo({
      path: localePath("/login"),
      query: baseName === "oauth-consent" ? to.query : undefined,
    });
  }

  if (canAccessRoute(user.value, baseName?.toString())) {
    return;
  }

  return await navigateTo({
    path: localePath("/"),
    query: { forbidden: "1" },
  });
});
