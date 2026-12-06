import { Body, Controller, Get, Patch, UseGuards } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { UserService } from "../../application/user.service";
import { AuthGuard } from "../../../auth/infrastructure/http/auth.guard";
import { CurrentUserId } from "./decorator/current-user.decorator";
import { UpdateProfileDto } from "./dto/update-profile.dto";
import type { UpdateProfileInput } from "./dto/update-profile.dto";
import { toUserResponse } from "./user.mapper";

@Controller("user")
@UseGuards(AuthGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get("profile")
  async getProfile(@CurrentUserId() userId: string) {
    return { user: toUserResponse(await this.userService.existingById(userId)) };
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Patch("profile")
  async updateProfile(
    @CurrentUserId() userId: string,
    @Body({ schema: UpdateProfileDto }) dto: UpdateProfileInput,
  ) {
    return { user: toUserResponse(await this.userService.updateUserName(userId, dto.userName)) };
  }
}
