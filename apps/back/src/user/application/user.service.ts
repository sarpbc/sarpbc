import { ConflictError } from "../../common/domain/errors/conflict-error";
import { ForbiddenError } from "../../common/domain/errors/forbidden-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import type { UserListQuery, UserQueries, UserTransaction, UserWriter } from "./ports/user-store";
import type { StaffPermission, StaffRole } from "@sarpbc/types";
import { roleHasAnyPermission } from "../domain/staff-access";

const existingUser = async (users: Pick<UserWriter, "findById">, id: string) => {
  const user = await users.findById(id);

  if (!user) {
    throw new NotFoundError("User not found");
  }

  return user;
};

export class UserService {
  constructor(
    private readonly users: UserQueries,
    private readonly transaction: UserTransaction,
  ) {}

  async list(query: UserListQuery) {
    return await this.users.list(query);
  }

  async findById(id: string) {
    return await this.users.findById(id);
  }

  async existingById(id: string) {
    return await existingUser(this.users, id);
  }

  async changeRole(actorId: string, targetId: string, role: StaffRole | null) {
    if (actorId === targetId) {
      throw new ForbiddenError("You cannot change your own role. Ask another admin.");
    }

    return await this.transaction.run(async ({ users }) => {
      const user = await existingUser(users, targetId);
      user.role = role;
      await users.save(user);

      return user;
    });
  }

  async hasAnyPermission(id: string, permissions: StaffPermission[]) {
    const user = await this.users.findById(id);

    return user !== null && roleHasAnyPermission(user.role, permissions);
  }

  async updateUserName(userId: string, userName: string) {
    return await this.transaction.run(async ({ users }) => {
      const user = await existingUser(users, userId);

      if (user.userName === userName) {
        return user;
      }

      if (await users.existsByUserName(userName, userId)) {
        throw new ConflictError("This username is already taken. Choose a different name.");
      }

      user.userName = userName;
      await users.save(user);

      return user;
    });
  }
}
