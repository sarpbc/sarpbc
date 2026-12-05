import { Controller, Get, Inject, Res } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  oauthProviderAuthServerMetadata,
  oauthProviderOpenIdConfigMetadata,
} from "@better-auth/oauth-provider";
import type { FastifyReply } from "fastify";
import {
  BETTER_AUTH,
  MCP_SCOPES_SUPPORTED,
  mcpOAuthUrls,
} from "../../../auth/infrastructure/better-auth";
import type { BetterAuth } from "../../../auth/infrastructure/better-auth";

const send = async (reply: FastifyReply, response: Response) => {
  reply.status(response.status);

  for (const [key, value] of response.headers) {
    reply.header(key, value);
  }

  await reply.send(await response.text());
};

@Controller(".well-known")
export class OAuthDiscoveryController {
  private readonly urls: ReturnType<typeof mcpOAuthUrls>;
  private readonly authServerMetadata: (request: Request) => Promise<Response>;
  private readonly openIdConfiguration: (request: Request) => Promise<Response>;

  constructor(@Inject(BETTER_AUTH) auth: BetterAuth, config: ConfigService) {
    this.urls = mcpOAuthUrls(config.getOrThrow<string>("api_url"));
    this.authServerMetadata = oauthProviderAuthServerMetadata(auth);
    this.openIdConfiguration = oauthProviderOpenIdConfigMetadata(auth);
  }

  @Get(["oauth-protected-resource", "oauth-protected-resource/mcp"])
  protectedResource() {
    return {
      authorization_servers: [this.urls.issuer],
      bearer_methods_supported: ["header"],
      resource: this.urls.resource,
      resource_name: "sarpbc.org",
      scopes_supported: MCP_SCOPES_SUPPORTED,
    };
  }

  @Get(["oauth-authorization-server", "oauth-authorization-server/auth"])
  async authorizationServer(@Res() reply: FastifyReply) {
    await send(reply, await this.authServerMetadata(this.metadataRequest()));
  }

  @Get("openid-configuration/auth")
  async openIdConfigurationDocument(@Res() reply: FastifyReply) {
    await send(reply, await this.openIdConfiguration(this.metadataRequest()));
  }

  private metadataRequest() {
    return new Request(this.urls.issuer, { headers: { accept: "application/json" } });
  }
}
