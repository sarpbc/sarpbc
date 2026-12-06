import { isNonEmptyString } from "@sarpbc/utils";
import type { UserList, UserListItem } from "@sarpbc/types";
import type { AssignableRole } from "~/types/user";

export const getUsers = async (query: { search?: string; limit: number; offset: number }) => {
  const res = await apiFetch<UserList>("/users", {
    query: { ...query, search: isNonEmptyString(query.search) ? query.search : undefined },
  });

  return { items: res.users, total: res.total };
};

export const changeUserRole = async (id: string, role: AssignableRole) =>
  await unwrap(
    apiFetch<{ user: UserListItem }>(`/users/${id}/role`, {
      body: { role },
      method: "PATCH",
    }),
    "user",
  );
