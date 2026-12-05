import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { FastifyReply, FastifyRequest } from "fastify";
import { AuthenticationError } from "../../../common/domain/errors/authentication-error";
import { ForbiddenError } from "../../../common/domain/errors/forbidden-error";
import { MCP_SCOPE, mcpOAuthUrls } from "../../../auth/infrastructure/better-auth";
import { UserService } from "../../../user/application/user.service";
import { isStaffRole } from "../../../user/domain/staff-access";
import type { McpUser } from "../mcp-user";
import { bearerToken, McpAccessTokenVerifier } from "./mcp-access-token";

export type McpRequest = FastifyRequest & { user: McpUser };

export const protectedResourceMetadataUrl = (apiUrl: string) =>
  `${new URL(mcpOAuthUrls(apiUrl).resource).origin}/.well-known/oauth-protected-resource/mcp`;

@Injectable()
export class McpAuthGuard implements CanActivate {
  private readonly resourceMetadataUrl: string;

  constructor(
    private readonly verifier: McpAccessTokenVerifier,
    private readonly users: UserService,
    config: ConfigService,
  ) {
    this.resourceMetadataUrl = protectedResourceMetadataUrl(config.getOrThrow<string>("api_url"));
  }

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<McpRequest>();
    const reply = context.switchToHttp().getResponse<FastifyReply>();
    const token = bearerToken(request.headers.authorization);
    const check = token === null ? null : await this.verifier.check(token);

    const challenge = (error?: string) => {
      const attributes = [
        ...(error === undefined ? [] : [`error="${error}"`]),
        `scope="${MCP_SCOPE}"`,
        `resource_metadata="${this.resourceMetadataUrl}"`,
      ];

      reply.header("WWW-Authenticate", `Bearer ${attributes.join(", ")}`);
    };

    switch (check?.status) {
      case "valid": {
        const user = await this.users.findById(check.userId);

        if (!user || !isStaffRole(user.role)) {
          throw new ForbiddenError("The MCP server is limited to staff accounts.");
        }

        request.user = { email: user.email, id: user.id, role: user.role };

        return true;
      }

      case "insufficient_scope": {
        challenge("insufficient_scope");

        throw new ForbiddenError(`Reconnect and grant the ${MCP_SCOPE} scope.`);
      }

      case "invalid":
      case undefined: {
        challenge(token === null ? undefined : "invalid_token");

        throw new AuthenticationError("Sign in to sarpbc.org to use the MCP server.");
      }

      default: {
        const unreachable: never = check;

        return unreachable;
      }
    }
  }
}
