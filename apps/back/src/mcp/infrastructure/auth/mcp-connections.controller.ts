import type { McpConnection } from "@sarpbc/types";
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import { BETTER_AUTH } from "../../../auth/infrastructure/better-auth";
import type { BetterAuth } from "../../../auth/infrastructure/better-auth";
import { AuthGuard } from "../../../auth/infrastructure/http/auth.guard";
import { CurrentUserId } from "../../../user/infrastructure/http/decorator/current-user.decorator";

const consentRow = z.object({ clientId: z.string(), createdAt: z.coerce.date() });
const clientRow = z.object({ clientId: z.string(), name: z.string().nullish() });

@Controller("mcp/connections")
@UseGuards(AuthGuard)
export class McpConnectionsController {
  constructor(@Inject(BETTER_AUTH) private readonly auth: BetterAuth) {}

  @Get()
  async list(@CurrentUserId() userId: string) {
    const { adapter } = await this.auth.$context;

    const consents = z.array(consentRow).parse(
      await adapter.findMany({
        model: "oauthConsent",
        sortBy: { direction: "desc", field: "createdAt" },
        where: [{ field: "userId", value: userId }],
      }),
    );

    const clients =
      consents.length === 0
        ? []
        : z.array(clientRow).parse(
            await adapter.findMany({
              model: "oauthClient",
              where: [
                {
                  field: "clientId",
                  operator: "in",
                  value: consents.map((consent) => consent.clientId),
                },
              ],
            }),
          );

    const names = new Map(clients.map((client) => [client.clientId, client.name ?? null]));

    return {
      connections: consents.map((consent) => ({
        clientId: consent.clientId,
        connectedAt: consent.createdAt.toISOString(),
        name: names.get(consent.clientId) ?? null,
      })),
    } satisfies { connections: McpConnection[] };
  }

  @Delete(":clientId")
  @HttpCode(HttpStatus.NO_CONTENT)
  async disconnect(@CurrentUserId() userId: string, @Param("clientId") clientId: string) {
    const { adapter } = await this.auth.$context;

    const where = [
      { field: "clientId", value: clientId },
      { field: "userId", value: userId },
    ];

    await adapter.deleteMany({ model: "oauthRefreshToken", where });
    await adapter.deleteMany({ model: "oauthAccessToken", where });
    await adapter.deleteMany({ model: "oauthConsent", where });
  }
}
