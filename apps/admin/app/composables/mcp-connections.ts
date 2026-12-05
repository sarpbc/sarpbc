import type { McpConnection } from "@sarpbc/types";

export const getMcpConnections = async () => {
  const res = await apiFetch<{ connections: McpConnection[] }>("/mcp/connections", {
    method: "GET",
  });

  return res.connections;
};

export const disconnectMcpClient = async (clientId: string) => {
  await apiFetch(`/mcp/connections/${encodeURIComponent(clientId)}`, { method: "DELETE" });
};
