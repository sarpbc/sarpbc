import { timingSafeEqual } from "node:crypto";
import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { FastifyRequest } from "fastify";
import { AuthenticationError } from "../../../common/domain/errors/authentication-error";

const BEARER = /^Bearer (?<token>\S+)$/u;

@Injectable()
export class ReplayWorkerGuard implements CanActivate {
  private readonly token: Buffer | null;

  constructor(config: ConfigService) {
    const token = config.get<string>("replayWorker.token");
    this.token = token === undefined || token === "" ? null : Buffer.from(token);
  }

  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const provided = BEARER.exec(request.headers.authorization ?? "")?.groups?.token;
    const candidate = Buffer.from(provided ?? "");

    if (
      this.token === null ||
      candidate.length !== this.token.length ||
      !timingSafeEqual(candidate, this.token)
    ) {
      throw new AuthenticationError("This endpoint is reserved for the replay worker.");
    }

    return true;
  }
}
