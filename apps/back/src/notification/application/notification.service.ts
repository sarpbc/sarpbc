import type { NotificationStore } from "./ports";
import { resolveReplyTargetLink } from "../../reply/domain/reply";

export class NotificationService {
  constructor(private readonly notificationRepository: NotificationStore) {}

  async listForUser(userId: string, limit: number) {
    const notifications = await this.notificationRepository.findForRecipient(userId, limit);

    return notifications.flatMap(({ createdAt, id, readAt, reply }) => {
      const target = resolveReplyTargetLink(reply);

      return target
        ? [
            {
              createdAt,
              id,
              readAt,
              reply: {
                author: { userName: reply.author.userName },
                content: reply.content,
                id: reply.id,
              },
              ...target,
            },
          ]
        : [];
    });
  }

  async getUnreadCount(userId: string) {
    return await this.notificationRepository.countUnread(userId);
  }

  async markRead(userId: string, ids?: string[]) {
    return { marked: await this.notificationRepository.markRead(userId, ids) };
  }
}
