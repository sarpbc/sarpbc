import {
  CallHandler,
  ExecutionContext,
  FileTypeValidator,
  HttpException,
  HttpStatus,
  MaxFileSizeValidator,
  mixin,
  NestInterceptor,
  PayloadTooLargeException,
} from "@nestjs/common";
import { canonicalImageContentType } from "@sarpbc/utils";
import { FastifyRequest } from "fastify";
import { createLogger } from "evlog";
import { z } from "zod";
import { requestLogContext } from "../logging/request-log-context";

export interface UploadedFile {
  buffer: Buffer;
  filename: string;
  size: number;
  mimetype: string;
  fieldname: string;
}

interface MultipartOptions {
  maxFileSize: number;
  fileType: RegExp;
  tooLarge: string;
  unreadable: string;
}

const fieldValue = z.string().catch("");

const isFileTooLarge = (cause: unknown) =>
  cause instanceof Error &&
  (("code" in cause && cause.code === "FST_REQ_FILE_TOO_LARGE") ||
    ("statusCode" in cause && cause.statusCode === 413));

/** Reads a form-data request into `request.storedFiles` (by field) and string fields into `request.body`. */
export const MultipartInterceptor = (options: MultipartOptions) => {
  const validators = [
    new MaxFileSizeValidator({ maxSize: options.maxFileSize }),
    new FileTypeValidator({ fileType: options.fileType }),
  ];

  class MixinInterceptor implements NestInterceptor {
    async intercept(context: ExecutionContext, next: CallHandler) {
      const req = context.switchToHttp().getRequest<FastifyRequest>();

      if (!req.isMultipart()) {
        throw new HttpException("The request should be a form-data", HttpStatus.BAD_REQUEST);
      }

      const files: Record<string, UploadedFile[]> = {};
      const body: Record<string, string> = {};

      try {
        for await (const part of req.parts()) {
          if (part.type !== "file") {
            body[part.fieldname] = fieldValue.parse(part.value);
            continue;
          }

          const buffer = await part.toBuffer();

          const file = {
            buffer,
            fieldname: part.fieldname,
            filename: part.filename,
            mimetype: canonicalImageContentType(part.mimetype),
            size: buffer.byteLength,
          };

          const checks = await Promise.all(
            validators.map(async (validator) => ({
              valid: await validator.isValid(file),
              validator,
            })),
          );

          const invalid = checks.find(({ valid }) => !valid);

          if (invalid) {
            throw new HttpException(
              invalid.validator.buildErrorMessage(file),
              HttpStatus.UNPROCESSABLE_ENTITY,
            );
          }

          files[part.fieldname] = [...(files[part.fieldname] ?? []), file];
        }
      } catch (error) {
        if (error instanceof HttpException) {
          throw error;
        }

        const log = createLogger({ component: "MultipartInterceptor", ...requestLogContext(req) });
        log.error(error instanceof Error ? error : new Error(String(error)));
        log.emit();

        if (isFileTooLarge(error)) {
          throw new PayloadTooLargeException(options.tooLarge);
        }

        throw new HttpException(options.unreadable, HttpStatus.BAD_REQUEST);
      }

      req.storedFiles = files;
      req.body = body;

      return next.handle();
    }
  }

  return mixin(MixinInterceptor);
};
