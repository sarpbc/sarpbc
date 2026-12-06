import type { McpConnection } from "@sarpbc/types";

export const getMcpConnections = async () =>
  await unwrap(apiFetch<{ connections: McpConnection[] }>("/mcp/connections"), "connections");

export const disconnectMcpClient = async (clientId: string) => {
  await apiFetch(`/mcp/connections/${encodeURIComponent(clientId)}`, { method: "DELETE" });
};
