import type { ReplyTargetType } from "./reply";

export interface TrackedStreamer {
  id: string;
  login: string;
  displayName: string | null;
  createdAt: string;
}

/** An MCP client the staff member authorized through OAuth. */
export interface McpConnection {
  clientId: string;
  name: string | null;
  connectedAt: string;
}

export interface ModerationReply {
  id: string;
  content: string;
  createdAt: string;
  hiddenAt: string | null;
  author: { id: string; userName: string };
  targetType: ReplyTargetType;
  targetId: string;
  targetLabel: string;
  targetPath: string;
  reportCount: number;
}
