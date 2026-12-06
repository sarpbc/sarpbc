import type { UserList } from "@sarpbc/types";
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from "@nestjs/common";
import { UserService } from "../../application/user.service";
import { CurrentUserId } from "./decorator/current-user.decorator";
import { ChangeUserRoleDto } from "./dto/change-user-role.dto";
import type { ChangeUserRoleInput } from "./dto/change-user-role.dto";
import { ListUsersQueryDto } from "./dto/list-users-query.dto";
import type { ListUsersQueryInput } from "./dto/list-users-query.dto";
import { toUserListItem } from "./user.mapper";
import { StaffOnly } from "./decorator/staff-only.decorator";

@Controller("users")
@StaffOnly("users.manage")
export class UsersController {
  constructor(private readonly userService: UserService) {}

  @Get()
  async list(@Query({ schema: ListUsersQueryDto }) query: ListUsersQueryInput) {
    const { users, total } = await this.userService.list(query);

    return { total, users: users.map((user) => toUserListItem(user)) } satisfies UserList;
  }

  @Patch(":id/role")
  async changeRole(
    @CurrentUserId() actorId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body({ schema: ChangeUserRoleDto }) dto: ChangeUserRoleInput,
  ) {
    const user = await this.userService.changeRole(
      actorId,
      id,
      dto.role === "member" ? null : dto.role,
    );

    return { user: toUserListItem(user) };
  }
}
