import { McpServer } from "@modelcontextprotocol/server";

import { registerEchoTool } from "./tools/index.js";

export const SERVER_NAME = "mcp-typescript-starter";
export const SERVER_VERSION = "0.1.0";

export const createMcpServer = (): McpServer => {
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });
  registerEchoTool(server);
  return server;
};
