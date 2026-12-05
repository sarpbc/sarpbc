import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { fromNodeHeaders } from "better-auth/node";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { AUTH_BASE_PATH, BETTER_AUTH } from "../better-auth";
import type { BetterAuth } from "../better-auth";

const rawBody = z.string().optional();

const authRoutes = (auth: BetterAuth) => async (instance: FastifyInstance) => {
  instance.removeAllContentTypeParsers();
  instance.addContentTypeParser("*", { parseAs: "string" }, (_request, body, done) => {
    done(null, body);
  });

  instance.route({
    handler: async (request, reply) => {
      const response = await auth.handler(
        new Request(new URL(request.url, auth.options.baseURL), {
          body: rawBody.parse(request.body),
          headers: fromNodeHeaders(request.headers),
          method: request.method,
        }),
      );

      reply.status(response.status);

      for (const [key, value] of response.headers) {
        if (key !== "set-cookie") {
          reply.header(key, value);
        }
      }

      const cookies = response.headers.getSetCookie();

      if (cookies.length > 0) {
        reply.header("set-cookie", cookies);
      }

      return await reply.send(response.body ? Buffer.from(await response.arrayBuffer()) : null);
    },
    method: ["GET", "POST"],
    url: `${AUTH_BASE_PATH}/*`,
  });
};

export const registerAuthRoutes = async (app: NestFastifyApplication) => {
  await app.register(authRoutes(app.get<BetterAuth>(BETTER_AUTH)));
};
