import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { ROSTER_CHANGED } from "../domain/roster-changed";
import { CachedTransfersRead } from "./cache/cached-transfers.read";

@Injectable()
export class TransfersCacheListener {
  constructor(private readonly transfers: CachedTransfersRead) {}

  @OnEvent(ROSTER_CHANGED)
  async rosterChanged() {
    await this.transfers.invalidate();
  }
}
