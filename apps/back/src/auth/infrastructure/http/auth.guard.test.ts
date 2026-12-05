import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host";
import { describe, expect, it } from "vitest";
import type { AuthenticatedUser } from "../../../common/application/models/authenticated-user";
import { AuthenticationError } from "../../../common/domain/errors/authentication-error";
import { AuthGuard } from "./auth.guard";

interface GuardRequest {
  headers: Record<string, string>;
  user?: AuthenticatedUser;
}

const guardWith = (session: { user: AuthenticatedUser & { name: string } } | null) => {
  const seen: Headers[] = [];

  const auth = {
    api: {
      getSession: async ({ headers }: { headers: Headers }) => {
        seen.push(headers);

        return await Promise.resolve(session);
      },
    },
  };

  return { guard: new AuthGuard(auth), seen };
};

const contextFor = (request: GuardRequest) => new ExecutionContextHost([request, {}]);

describe(AuthGuard, () => {
  it("attaches the session user to the request", async () => {
    const { guard, seen } = guardWith({
      user: { email: "fan@sarpbc.org", id: "user-1", name: "fan" },
    });

    const request: GuardRequest = { headers: { cookie: "sarpbc.session_token=abc" } };

    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
    expect(request.user).toStrictEqual({ email: "fan@sarpbc.org", id: "user-1" });
    expect(seen[0]?.get("cookie")).toBe("sarpbc.session_token=abc");
  });

  it("rejects a request without a session", async () => {
    const { guard } = guardWith(null);
    const request: GuardRequest = { headers: {} };

    await expect(guard.canActivate(contextFor(request))).rejects.toBeInstanceOf(
      AuthenticationError,
    );
    expect(request.user).toBeUndefined();
  });
});
