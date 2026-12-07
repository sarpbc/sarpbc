import type { EntityManager } from "@mikro-orm/postgresql";
import { ReplyNotification } from "./reply-notification.entity";
import {
  REPLY_HAS_TARGET,
  REPLY_POPULATE,
  replySnapshot,
} from "../../../reply/infrastructure/reply-persistence";
import type { NotificationStore } from "../../application/ports";

const visibleFor = (recipientId: string) => ({
  recipient: { id: recipientId },
  reply: { $or: REPLY_HAS_TARGET, hiddenAt: null, replyTo: { hiddenAt: null } },
});

export class MikroNotificationStore implements NotificationStore {
  constructor(private readonly em: EntityManager) {}

  async findForRecipient(id: string, limit: number) {
    const rows = await this.em.find(ReplyNotification, visibleFor(id), {
      limit,
      orderBy: { createdAt: "DESC" },
      populate: ["reply", ...REPLY_POPULATE.map((relation) => `reply.${relation}` as const)],
    });

    return rows.map((row) => ({
      createdAt: new Date(row.createdAt),
      id: row.id,
      readAt: row.readAt ? new Date(row.readAt) : null,
      reply: replySnapshot(row.reply),
    }));
  }

  async countUnread(id: string) {
    return await this.em.count(ReplyNotification, { ...visibleFor(id), readAt: null });
  }

  async markRead(id: string, ids?: string[]) {
    return await this.em.nativeUpdate(
      ReplyNotification,
      {
        readAt: null,
        recipient: { id },
        ...(ids !== undefined && ids.length > 0 && { id: { $in: ids } }),
      },
      { readAt: new Date() },
    );
  }
}
