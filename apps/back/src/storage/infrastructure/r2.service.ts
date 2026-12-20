import { InternalServerErrorException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { nodeEnvironment } from "../../infrastructure/config/env.validation";
import { IMAGE_FILE_EXTENSIONS } from "@sarpbc/utils";
import type { ImageContentType, ImageUploadTarget } from "@sarpbc/utils";
import type { ObjectStorage } from "../application/ports/object-storage";
import { IMAGE_PREFIXES } from "../domain/image-upload";

interface R2Connection {
  client: S3Client;
  bucket: string;
  publicBaseUrl: string;
}

export interface ObjectOperationLogger {
  set: (fields: { stored: boolean }) => void;
  error: (error: Error) => void;
  emit: () => void;
}

type LogFields = Record<string, string | number | undefined>;

const imageKey = (target: ImageUploadTarget, contentType: ImageContentType) =>
  `${IMAGE_PREFIXES[target]}/${randomUUID()}.${IMAGE_FILE_EXTENSIONS[contentType]}`;

export class R2Service implements ObjectStorage {
  private connection: R2Connection | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly createLogger: (context: LogFields) => ObjectOperationLogger,
  ) {}

  private connect() {
    if (this.connection) {
      return this.connection;
    }

    const accountId = this.config.get<string>("r2_account_id");

    const endpoint =
      this.config.get<string>("r2_endpoint")?.replace(/\/$/u, "") ??
      (accountId === undefined ? undefined : `https://${accountId}.r2.cloudflarestorage.com`);

    const accessKeyId = this.config.get<string>("r2_access_key_id");
    const secretAccessKey = this.config.get<string>("r2_secret_access_key");
    const publicBaseUrl = this.config.get<string>("r2_public_base_url");

    if (
      endpoint === undefined ||
      accessKeyId === undefined ||
      secretAccessKey === undefined ||
      publicBaseUrl === undefined
    ) {
      throw new InternalServerErrorException(
        "R2 storage is not configured. Set R2 credentials, R2_ENDPOINT (or R2_ACCOUNT_ID), and R2_PUBLIC_BASE_URL.",
      );
    }

    this.connection = {
      bucket: this.config.getOrThrow<string>("r2_bucket"),
      client: new S3Client({
        credentials: { accessKeyId, secretAccessKey },
        endpoint,
        region: "auto",
      }),
      publicBaseUrl: publicBaseUrl.replace(/\/$/u, ""),
    };

    return this.connection;
  }

  async createImageUploadUrl(contentType: ImageContentType, target: ImageUploadTarget) {
    const { client, bucket, publicBaseUrl } = this.connect();
    const key = imageKey(target, contentType);
    const command = new PutObjectCommand({ Bucket: bucket, ContentType: contentType, Key: key });
    const uploadUrl = await getSignedUrl(client, command, { expiresIn: 600 });

    return { key, publicUrl: `${publicBaseUrl}/${key}`, uploadUrl };
  }

  /** A time-limited link to read a private object, such as a stored replay file. */
  async createDownloadUrl(key: string, expiresIn: number) {
    const { client, bucket } = this.connect();

    return await getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), {
      expiresIn,
    });
  }

  /** A time-limited link to write `key` with `contentType`, outside the image prefixes. */
  async createUploadUrl(key: string, contentType: string, expiresIn: number) {
    const { client, bucket } = this.connect();
    const command = new PutObjectCommand({ Bucket: bucket, ContentType: contentType, Key: key });

    return await getSignedUrl(client, command, { expiresIn });
  }

  async uploadImage(bytes: Uint8Array, contentType: ImageContentType, target: ImageUploadTarget) {
    const key = imageKey(target, contentType);

    return await this.store(
      "uploadImage",
      { imageContentType: contentType, imageSize: bytes.byteLength, key, target },
      key,
      async (client, bucket) =>
        await client.send(
          new PutObjectCommand({ Body: bytes, Bucket: bucket, ContentType: contentType, Key: key }),
        ),
      "Image could not be stored. Try again, or pick a different JPEG, PNG, WebP, or GIF.",
    );
  }

  async putObject(key: string, bytes: Uint8Array, contentType: string) {
    return await this.store(
      "putObject",
      { imageContentType: contentType, imageSize: bytes.byteLength, key },
      key,
      async (client, bucket) =>
        await client.send(
          new PutObjectCommand({
            Body: bytes,
            Bucket: bucket,
            CacheControl: "public, max-age=31536000, immutable",
            ContentType: contentType,
            Key: key,
          }),
        ),
    );
  }

  async copyObject(sourceKey: string, key: string) {
    return await this.store(
      "copyObject",
      { key, sourceKey },
      key,
      async (client, bucket) =>
        await client.send(
          new CopyObjectCommand({
            Bucket: bucket,
            CopySource: encodeURI(`${bucket}/${sourceKey}`),
            Key: key,
          }),
        ),
    );
  }

  async deleteObject(key: string) {
    await this.operation("deleteObject", { key }, async ({ client, bucket }) => {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    });
  }

  private async store(
    action: string,
    fields: LogFields,
    key: string,
    send: (client: S3Client, bucket: string) => Promise<object>,
    failureMessage?: string,
  ) {
    return await this.operation(
      action,
      fields,
      async ({ client, bucket, publicBaseUrl }) => {
        await send(client, bucket);

        return { key, publicUrl: `${publicBaseUrl}/${key}` };
      },
      failureMessage,
    );
  }

  private async operation<T>(
    action: string,
    fields: LogFields,
    work: (connection: R2Connection) => Promise<T>,
    failureMessage = "The image could not be stored. Try again.",
  ) {
    const connection = this.connect();

    const log = this.createLogger({
      action,
      bucket: connection.bucket,
      component: R2Service.name,
      environment: nodeEnvironment(),
      ...fields,
    });

    try {
      const result = await work(connection);
      log.set({ stored: true });

      return result;
    } catch (error) {
      log.error(error instanceof Error ? error : new Error(String(error)));
      throw new InternalServerErrorException(failureMessage);
    } finally {
      log.emit();
    }
  }
}
