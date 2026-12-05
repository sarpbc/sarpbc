import { ConflictError } from "../../common/domain/errors/conflict-error";
import { ForbiddenError } from "../../common/domain/errors/forbidden-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import type { UserListQuery, UserQueries, UserTransaction } from "./ports/user-store";
import type { StaffPermission, StaffRole } from "@sarpbc/types";
import { roleHasAnyPermission } from "../domain/staff-access";

export class UserService {
  constructor(
    private readonly users: UserQueries,
    private readonly transaction: UserTransaction,
  ) {}

  async list(query: UserListQuery) {
    return await this.users.list(query);
  }

  async changeRole(actorId: string, targetId: string, role: StaffRole | null) {
    if (actorId === targetId) {
      throw new ForbiddenError("You cannot change your own role. Ask another admin.");
    }

    return await this.transaction.run(async ({ users }) => {
      const user = await users.findById(targetId);

      if (!user) {
        throw new NotFoundError("User not found");
      }

      user.role = role;
      await users.save(user);

      return user;
    });
  }

  async findOneByEmail(email: string) {
    return await this.users.findByEmail(email);
  }

  async findById(id: string) {
    return await this.users.findById(id);
  }

  async hasAnyPermission(id: string, permissions: StaffPermission[]) {
    const user = await this.users.findById(id);

    if (!user) {
      return false;
    }

    return roleHasAnyPermission(user.role, permissions);
  }

  async updateUserName(userId: string, userName: string) {
    return await this.transaction.run(async ({ users }) => {
      const user = await users.findById(userId);

      if (!user) {
        throw new NotFoundError("User not found");
      }

      if (user.userName !== userName) {
        if (await users.existsByUserName(userName, userId)) {
          throw new ConflictError("This username is already taken. Choose a different name.");
        }

        user.userName = userName;
        await users.save(user);
      }

      return user;
    });
  }
}
