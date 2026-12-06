import type { AuthenticatedUser } from "../../application/models/authenticated-user";
import type { UploadedFile } from "./multipart.interceptor";

declare module "fastify" {
  interface FastifyRequest {
    storedFiles: Record<string, UploadedFile[]> | undefined;
    body: unknown;
    user?: AuthenticatedUser;
  }
}
