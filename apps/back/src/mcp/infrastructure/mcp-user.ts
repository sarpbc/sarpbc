import type { StaffRole } from "@sarpbc/types";
import type { AuthenticatedUser } from "../../common/application/models/authenticated-user";

export interface McpUser extends AuthenticatedUser {
  role: StaffRole;
}
