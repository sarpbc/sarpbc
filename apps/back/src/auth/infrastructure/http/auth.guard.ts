import { CanActivate, ExecutionContext, Inject, Injectable } from "@nestjs/common";
import { fromNodeHeaders } from "better-auth/node";
import type { FastifyRequest } from "fastify";
import { AuthenticationError } from "../../../common/domain/errors/authentication-error";
import { BETTER_AUTH } from "../better-auth";
import type { SessionReader } from "../better-auth";

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(BETTER_AUTH) private readonly auth: SessionReader) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const session = await this.auth.api.getSession({ headers: fromNodeHeaders(request.headers) });

    if (!session) {
      throw new AuthenticationError("Sign in to continue.");
    }

    request.user = { email: session.user.email, id: session.user.id };

    return true;
  }
}
