import { NestFactory } from "@nestjs/core";
import { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ConfigService } from "@nestjs/config";
import { initLogger } from "evlog";
import { AppModule } from "./app.module";
import { loadEnv } from "./infrastructure/config/env.validation";
import { configureApp } from "./configure-app";
import { registerAuthRoutes } from "./auth/infrastructure/http/auth.routes";
import { createHttpAdapter } from "./infrastructure/http/fastify-adapter";

const { NODE_ENV, production } = loadEnv();

const loggerEnv = {
  environment: NODE_ENV,
  service: "sarpbc-back",
};

if (production) {
  initLogger({
    env: loggerEnv,
    sampling: {
      keep: [{ duration: 1000 }, { status: 400 }],
      rates: {
        debug: 0,
        error: 100,
        info: 5,
        warn: 50,
      },
    },
  });
} else {
  initLogger({
    env: loggerEnv,
  });
}

const bootstrap = async () => {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, createHttpAdapter());

  const configService = app.get(ConfigService);
  await configureApp(app, configService.getOrThrow<string[]>("corsOrigins"));
  await registerAuthRoutes(app);

  await app.listen(configService.getOrThrow<number>("port"), "0.0.0.0");
};

void bootstrap();
