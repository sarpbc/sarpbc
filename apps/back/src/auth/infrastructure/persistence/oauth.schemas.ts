import { defineEntity, p } from "@mikro-orm/core";
import { User } from "../../../user/infrastructure/user-persistence";
import { SessionSchema } from "./auth.schemas";

export const JwksSchema = defineEntity({
  name: "Jwks",
  properties: {
    alg: p.text().nullable(),
    createdAt: p.datetime().type("timestamptz"),
    crv: p.text().nullable(),
    expiresAt: p.datetime().type("timestamptz").nullable(),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    privateKey: p.text(),
    publicKey: p.text(),
  },
  tableName: "jwks",
});

export const OauthClientSchema = defineEntity({
  name: "OauthClient",
  properties: {
    applicationType: p.text().nullable(),
    backchannelLogoutSessionRequired: p.boolean().nullable(),
    backchannelLogoutUri: p.text().nullable(),
    clientCredentialsScopes: p.json().$type<string[]>().nullable(),
    clientDiscoveryId: p.text().nullable(),
    clientId: p.text().unique(),
    clientSecret: p.text().nullable(),
    contacts: p.json().$type<string[]>().nullable(),
    createdAt: p.datetime().type("timestamptz").nullable(),
    disabled: p.boolean().nullable(),
    dpopBoundAccessTokens: p.boolean().nullable(),
    enableEndSession: p.boolean().nullable(),
    grantTypes: p.json().$type<string[]>().nullable(),
    icon: p.text().nullable(),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    jwks: p.text().nullable(),
    jwksUri: p.text().nullable(),
    metadata: p.json().nullable(),
    name: p.text().nullable(),
    policy: p.text().nullable(),
    postLogoutRedirectUris: p.json().$type<string[]>().nullable(),
    redirectUris: p.json().$type<string[]>(),
    referenceId: p.text().nullable(),
    requirePKCE: p.boolean().nullable(),
    responseTypes: p.json().$type<string[]>().nullable(),
    scopes: p.json().$type<string[]>().nullable(),
    skipConsent: p.boolean().nullable(),
    softwareId: p.text().nullable(),
    softwareStatement: p.text().nullable(),
    softwareVersion: p.text().nullable(),
    subjectType: p.text().nullable(),
    tokenEndpointAuthMethod: p.text().nullable(),
    tos: p.text().nullable(),
    updatedAt: p.datetime().type("timestamptz").nullable(),
    uri: p.text().nullable(),
    user: p.manyToOne(User).nullable().deleteRule("cascade").index(),
  },
});

export const OauthResourceSchema = defineEntity({
  name: "OauthResource",
  properties: {
    accessTokenTtl: p.integer().nullable(),
    allowedScopes: p.json().$type<string[]>().nullable(),
    createdAt: p.datetime().type("timestamptz").nullable(),
    customClaims: p.json().nullable(),
    disabled: p.boolean().nullable(),
    dpopBoundAccessTokensRequired: p.boolean().nullable(),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    identifier: p.text().unique(),
    metadata: p.json().nullable(),
    name: p.text(),
    policyVersion: p.integer().nullable(),
    refreshTokenTtl: p.integer().nullable(),
    signingAlgorithm: p.text().nullable(),
    signingKeyId: p.text().nullable(),
    updatedAt: p.datetime().type("timestamptz").nullable(),
  },
});

export const OauthClientResourceSchema = defineEntity({
  name: "OauthClientResource",
  properties: {
    client: p
      .manyToOne(OauthClientSchema)
      .targetKey("clientId")
      .fieldName("client_id")
      .deleteRule("cascade")
      .index(),
    createdAt: p.datetime().type("timestamptz").nullable(),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    metadata: p.json().nullable(),
    resource: p
      .manyToOne(OauthResourceSchema)
      .targetKey("identifier")
      .fieldName("resource_id")
      .deleteRule("cascade")
      .index(),
  },
  uniques: [{ properties: ["client", "resource"] }],
});

export const OauthRefreshTokenSchema = defineEntity({
  name: "OauthRefreshToken",
  properties: {
    authTime: p.datetime().type("timestamptz").nullable(),
    authorizationCodeId: p.text().nullable().index(),
    client: p
      .manyToOne(OauthClientSchema)
      .targetKey("clientId")
      .fieldName("client_id")
      .deleteRule("cascade")
      .index(),
    confirmation: p.json().nullable(),
    createdAt: p.datetime().type("timestamptz"),
    expiresAt: p.datetime().type("timestamptz"),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    referenceId: p.text().nullable(),
    requestedUserInfoClaims: p.json().$type<string[]>().nullable(),
    resources: p.json().$type<string[]>().nullable(),
    revoked: p.datetime().type("timestamptz").nullable(),
    rotatedAt: p.datetime().type("timestamptz").nullable(),
    rotationReplayExpiresAt: p.datetime().type("timestamptz").nullable(),
    rotationReplayResponse: p.text().nullable(),
    scopes: p.json().$type<string[]>(),
    session: p.manyToOne(SessionSchema).nullable().deleteRule("set null").index(),
    token: p.text().unique(),
    user: p.manyToOne(User).deleteRule("cascade").index(),
  },
});

export const OauthAccessTokenSchema = defineEntity({
  name: "OauthAccessToken",
  properties: {
    authorizationCodeId: p.text().nullable().index(),
    client: p
      .manyToOne(OauthClientSchema)
      .targetKey("clientId")
      .fieldName("client_id")
      .deleteRule("cascade")
      .index(),
    confirmation: p.json().nullable(),
    createdAt: p.datetime().type("timestamptz"),
    expiresAt: p.datetime().type("timestamptz"),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    referenceId: p.text().nullable(),
    refresh: p.manyToOne(OauthRefreshTokenSchema).nullable().deleteRule("cascade").index(),
    requestedUserInfoClaims: p.json().$type<string[]>().nullable(),
    resources: p.json().$type<string[]>().nullable(),
    revoked: p.datetime().type("timestamptz").nullable(),
    scopes: p.json().$type<string[]>(),
    session: p.manyToOne(SessionSchema).nullable().deleteRule("set null").index(),
    token: p.text().unique(),
    user: p.manyToOne(User).nullable().deleteRule("cascade").index(),
  },
});

export const OauthConsentSchema = defineEntity({
  name: "OauthConsent",
  properties: {
    client: p
      .manyToOne(OauthClientSchema)
      .targetKey("clientId")
      .fieldName("client_id")
      .deleteRule("cascade")
      .index(),
    createdAt: p.datetime().type("timestamptz"),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    referenceId: p.text().nullable(),
    requestedUserInfoClaims: p.json().$type<string[]>().nullable(),
    resources: p.json().$type<string[]>().nullable(),
    scopes: p.json().$type<string[]>(),
    updatedAt: p.datetime().type("timestamptz"),
    user: p.manyToOne(User).nullable().deleteRule("cascade").index(),
  },
});

export const OauthClientAssertionSchema = defineEntity({
  name: "OauthClientAssertion",
  properties: {
    expiresAt: p.datetime().type("timestamptz"),
    id: p.text().primary(),
  },
});
