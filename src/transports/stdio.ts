import { type Transport } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";

import { createMcpServer } from "../server.js";

export type RunningStdioTransport = {
  readonly close: () => Promise<void>;
};

export const startStdioTransport = (
  transport?: Transport,
): RunningStdioTransport => {
  const handle = serveStdio(createMcpServer, {
    ...(transport === undefined ? {} : { transport }),
    onerror: (error) => {
      console.error(`stdio transport error: ${error.message}`);
    },
  });
  return { close: () => handle.close() };
};
