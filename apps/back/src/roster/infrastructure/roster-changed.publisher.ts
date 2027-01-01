import { Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { log } from "evlog";
import { ROSTER_CHANGED } from "../domain/roster-changed";

@Injectable()
export class RosterChangedPublisher {
  constructor(private readonly emitter: EventEmitter2) {}

  async publish() {
    try {
      await this.emitter.emitAsync(ROSTER_CHANGED);
    } catch (error) {
      log.warn({
        component: RosterChangedPublisher.name,
        error: error instanceof Error ? error : new Error(String(error)),
        message: "RosterChanged publication failed",
      });
    }
  }
}
