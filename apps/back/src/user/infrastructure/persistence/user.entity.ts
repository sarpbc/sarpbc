import { defineEntity, p } from "@mikro-orm/core";
import type { StaffRole } from "@sarpbc/types";

export class User {
  id!: string;
  role: StaffRole | null = null;
  email!: string;
  emailVerified = false;
  userName!: string;
  avatarUrl: string | null;
  createdAt = new Date();
  updatedAt = new Date();

  constructor(email: string, userName: string, avatarUrl: string | null = null) {
    this.email = email;
    this.userName = userName;
    this.avatarUrl = avatarUrl;
  }
}

export const UserSchema = defineEntity({
  class: User,
  properties: {
    avatarUrl: p.string().nullable(),
    createdAt: p.datetime().type("timestamptz").defaultRaw("now()"),
    email: p.string().unique(),
    emailVerified: p.boolean().default(false).hidden(),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    role: p.string().nullable().hidden(),
    updatedAt: p.datetime().type("timestamptz").defaultRaw("now()").hidden(),
    userName: p.string(),
  },
});
