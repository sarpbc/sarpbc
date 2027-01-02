import { applyDecorators, SetMetadata, UseGuards } from "@nestjs/common";
import type { StaffPermission } from "@sarpbc/types";
import { AuthGuard } from "../../../../auth/infrastructure/http/auth.guard";
import { PermissionGuard, STAFF_PERMISSIONS_KEY } from "../user.guard";

export const StaffOnly = (...permissions: StaffPermission[]) =>
  applyDecorators(
    UseGuards(AuthGuard, PermissionGuard),
    SetMetadata(STAFF_PERMISSIONS_KEY, permissions),
  );
