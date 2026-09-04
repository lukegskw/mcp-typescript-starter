#!/usr/bin/env node
import { z } from "zod";

import {
  commandLineTransport,
  loadConfig,
  startHttpTransport,
  startStdioTransport,
} from "./index.js";

const installShutdown = (close: () => Promise<void>): void => {
  let closing = false;
  const shutdown = (): void => {
    if (closing) {
      return;
    }
    closing = true;
    void close().then(
      () => {
        process.exitCode = 0;
      },
      () => {
        console.error("mcp-typescript-starter failed to shut down cleanly");
        process.exitCode = 1;
      },
    );
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
};

const main = async (): Promise<void> => {
  const transportOverride = commandLineTransport(process.argv.slice(2));
  const config = loadConfig(
    transportOverride === undefined
      ? process.env
      : { ...process.env, MCP_TRANSPORT: transportOverride },
  );

  if (config.transport === "stdio") {
    installShutdown(startStdioTransport().close);
    return;
  }

  const transport = await startHttpTransport(config);
  console.error(
    `mcp-typescript-starter listening on http://${config.host}:${String(transport.port)}/mcp`,
  );
  installShutdown(transport.close);
};

void main().catch((cause: unknown) => {
  const detail =
    cause instanceof z.ZodError
      ? z.prettifyError(cause)
      : cause instanceof Error
        ? cause.message
        : "unknown startup error";
  console.error(`mcp-typescript-starter failed to start: ${detail}`);
  process.exitCode = 1;
});
