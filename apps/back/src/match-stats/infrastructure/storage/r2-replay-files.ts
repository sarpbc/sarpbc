import type { R2Service } from "../../../storage/infrastructure/r2.service";
import type { ReplayFiles } from "../../application/ports";

const REPLAY_CONTENT_TYPE = "application/octet-stream";

export class R2ReplayFiles implements ReplayFiles {
  constructor(private readonly r2: Pick<R2Service, "createDownloadUrl" | "createUploadUrl">) {}

  async downloadUrl(key: string, expiresInSeconds: number) {
    return await this.r2.createDownloadUrl(key, expiresInSeconds);
  }

  async uploadUrl(key: string, expiresInSeconds: number) {
    return await this.r2.createUploadUrl(key, REPLAY_CONTENT_TYPE, expiresInSeconds);
  }
}
