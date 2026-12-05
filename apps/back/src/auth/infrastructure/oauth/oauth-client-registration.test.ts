import { describe, expect, it } from "vitest";
import {
  isRegisteredStandIn,
  toRequestedRedirectUris,
  toValidatedRegistration,
} from "./oauth-client-registration";

const CURSOR = "cursor://anysphere.cursor-mcp/oauth/callback";

// oxlint-disable-next-line no-script-url
const SCRIPT_URI = "javascript:alert(1)";

const validate = (redirectUris: string[], applicationType?: string) =>
  toValidatedRegistration({ application_type: applicationType, redirect_uris: redirectUris });

describe("MCP client registration", () => {
  it("marks loopback and private-use clients native", () => {
    expect(validate(["http://127.0.0.1:33418/callback"]).application_type).toBe("native");
    expect(validate([CURSOR]).application_type).toBe("native");
  });

  it("keeps web clients and declared application types", () => {
    expect(validate(["https://claude.ai/api/mcp/auth_callback"]).application_type).toBeUndefined();
    expect(validate(["http://localhost:3000/callback"], "web").application_type).toBe("web");
  });

  it("answers registration with the requested private-use URIs", () => {
    const uris = [CURSOR, "http://localhost:8787/callback"];
    const stored = validate(uris).redirect_uris;

    expect(stored[0]).toMatch(/^org\.sarpbc\.redirect:\//u);
    expect(stored[1]).toBe(uris[1]);
    expect(toRequestedRedirectUris(stored)).toStrictEqual(uris);
  });

  it("accepts an authorization redirect only when its stand-in is registered", () => {
    const stored = validate([CURSOR]).redirect_uris;

    expect(isRegisteredStandIn(CURSOR, stored)).toBe(true);
    expect(isRegisteredStandIn("cursor://other/callback", stored)).toBe(false);
    expect(isRegisteredStandIn("https://evil.example/cb", stored)).toBe(false);
  });

  it.each([SCRIPT_URI, "file:///etc/passwd", "cursor://x/callback#a"])(
    "leaves %s for Better Auth to reject",
    (uri) => {
      expect(validate([uri]).redirect_uris).toStrictEqual([uri]);
    },
  );

  it("never turns a smuggled stand-in into a forbidden URI", () => {
    const smuggled = `org.sarpbc.redirect:/${Buffer.from(SCRIPT_URI).toString("hex")}`;

    expect(toRequestedRedirectUris([smuggled])).toStrictEqual([smuggled]);
    expect(isRegisteredStandIn(SCRIPT_URI, [smuggled])).toBe(false);
  });

  it("reports nothing to restore when every URI was kept", () => {
    expect(
      toRequestedRedirectUris(["https://chatgpt.com/connector_platform_oauth_redirect"]),
    ).toBeNull();
  });
});
