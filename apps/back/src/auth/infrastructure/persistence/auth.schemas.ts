import { defineEntity, p } from "@mikro-orm/core";
import { User } from "../../../user/infrastructure/user-persistence";

export const SessionSchema = defineEntity({
  name: "Session",
  properties: {
    createdAt: p.datetime().type("timestamptz").defaultRaw("now()"),
    expiresAt: p.datetime().type("timestamptz"),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    ipAddress: p.text().nullable(),
    token: p.text().unique(),
    updatedAt: p.datetime().type("timestamptz").defaultRaw("now()"),
    user: p.manyToOne(User).deleteRule("cascade").index(),
    userAgent: p.text().nullable(),
  },
});

export const AccountSchema = defineEntity({
  name: "Account",
  properties: {
    accessToken: p.text().nullable(),
    accessTokenExpiresAt: p.datetime().type("timestamptz").nullable(),
    accountId: p.text(),
    createdAt: p.datetime().type("timestamptz").defaultRaw("now()"),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    idToken: p.text().nullable(),
    password: p.text().nullable(),
    providerId: p.text(),
    refreshToken: p.text().nullable(),
    refreshTokenExpiresAt: p.datetime().type("timestamptz").nullable(),
    scope: p.text().nullable(),
    updatedAt: p.datetime().type("timestamptz").defaultRaw("now()"),
    user: p.manyToOne(User).deleteRule("cascade").index(),
  },
  uniques: [{ properties: ["providerId", "accountId"] }],
});

export const VerificationSchema = defineEntity({
  name: "Verification",
  properties: {
    createdAt: p.datetime().type("timestamptz").defaultRaw("now()"),
    expiresAt: p.datetime().type("timestamptz"),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    identifier: p.text().index(),
    updatedAt: p.datetime().type("timestamptz").defaultRaw("now()"),
    value: p.text(),
  },
});
