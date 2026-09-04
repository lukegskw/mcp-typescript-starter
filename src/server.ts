import { McpServer } from "@modelcontextprotocol/server";

import { registerEchoTool } from "./tools/index.js";
import { SERVER_VERSION } from "./version.js";

export const SERVER_NAME = "mcp-typescript-starter";

export const createMcpServer = (): McpServer => {
  const server = new McpServer(
    {
      name: SERVER_NAME,
      version: SERVER_VERSION,
    },
    {
      instructions:
        "Use the echo tool to verify that the MCP connection accepts validated input and returns structured output. The tool performs no external I/O and does not persist data.",
    },
  );
  registerEchoTool(server);
  return server;
};
