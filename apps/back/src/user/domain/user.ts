import type { StaffRole } from "@sarpbc/types";

export class User {
  id!: string;
  role: StaffRole | null = null;
  createdAt = new Date();
  userName: string;
  avatarUrl: string | null;

  constructor(
    readonly email: string,
    userName: string,
    avatarUrl: string | null = null,
  ) {
    this.userName = userName;
    this.avatarUrl = avatarUrl;
  }
}
