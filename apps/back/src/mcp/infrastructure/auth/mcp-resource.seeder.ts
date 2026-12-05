import { Inject, Injectable } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { BETTER_AUTH, mcpOAuthUrls } from "../../../auth/infrastructure/better-auth";
import type { BetterAuth } from "../../../auth/infrastructure/better-auth";

@Injectable()
export class McpResourceSeeder implements OnApplicationBootstrap {
  private readonly resource: string;

  constructor(
    @Inject(BETTER_AUTH) private readonly auth: BetterAuth,
    config: ConfigService,
  ) {
    this.resource = mcpOAuthUrls(config.getOrThrow<string>("api_url")).resource;
  }

  async onApplicationBootstrap() {
    const { adapter } = await this.auth.$context;
    const where = [{ field: "identifier", value: this.resource }];

    if ((await adapter.findOne({ model: "oauthResource", where })) !== null) {
      return;
    }

    const now = new Date();
    await adapter.create({
      data: {
        createdAt: now,
        disabled: false,
        dpopBoundAccessTokensRequired: false,
        identifier: this.resource,
        name: "sarpbc.org MCP server",
        policyVersion: 1,
        updatedAt: now,
      },
      model: "oauthResource",
    });
  }
}
