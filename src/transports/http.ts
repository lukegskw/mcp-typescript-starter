import { type ServerType, serve } from "@hono/node-server";
import { createMcpHonoApp } from "@modelcontextprotocol/hono";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";

import { type AppConfig } from "../config.js";
import { createMcpServer } from "../server.js";

const MAX_HTTP_BODY_BYTES = 1024 * 1024;

export type HttpApplication = {
  readonly app: Hono;
  readonly close: () => Promise<void>;
};

export type RunningHttpTransport = {
  readonly port: number;
  readonly close: () => Promise<void>;
};

const methodNotAllowed = (): Response =>
  Response.json(
    {
      jsonrpc: "2.0",
      error: { code: -32_000, message: "Method not allowed" },
      id: null,
    },
    { status: 405 },
  );

export const createHttpApplication = (config: AppConfig): HttpApplication => {
  const handler = createMcpHandler(createMcpServer);
  const app = new Hono();

  app.use(
    "/mcp",
    bodyLimit({
      maxSize: MAX_HTTP_BODY_BYTES,
      onError: () =>
        Response.json(
          {
            jsonrpc: "2.0",
            error: {
              code: -32_000,
              message: `Request body cannot exceed ${String(MAX_HTTP_BODY_BYTES)} bytes`,
            },
            id: null,
          },
          { status: 413 },
        ),
    }),
  );

  const mcpApp = createMcpHonoApp({
    host: config.host,
    ...(config.allowedHosts === undefined
      ? {}
      : {
          allowedHosts: [...config.allowedHosts],
          allowedOrigins: [...config.allowedHosts],
        }),
  });

  mcpApp.get("/healthz", (context) => context.json({ status: "ok" }));
  mcpApp.post("/mcp", (context) => handler.fetch(context.req.raw));
  mcpApp.get("/mcp", methodNotAllowed);
  mcpApp.delete("/mcp", methodNotAllowed);
  app.route("/", mcpApp);

  return { app, close: () => handler.close() };
};

const closeListener = (server: ServerType): Promise<void> =>
  new Promise((resolve, reject) => {
    server.close((error) => {
      if (error === undefined) {
        resolve();
      } else {
        reject(error);
      }
    });
  });

export const startHttpTransport = async (
  config: AppConfig,
): Promise<RunningHttpTransport> => {
  const application = createHttpApplication(config);
  let server: ServerType | undefined;
  let port: number;
  try {
    port = await new Promise<number>((resolve, reject) => {
      const handleError = (error: Error): void => {
        reject(error);
      };
      server = serve(
        {
          fetch: application.app.fetch,
          hostname: config.host,
          port: config.port,
        },
        (address) => {
          server?.off("error", handleError);
          resolve(address.port);
        },
      );
      server.once("error", handleError);
    });
  } catch (cause) {
    await application.close();
    throw cause;
  }

  if (server === undefined) {
    await application.close();
    throw new Error("HTTP server did not start");
  }

  const runningServer = server;
  return {
    port,
    close: () =>
      Promise.all([closeListener(runningServer), application.close()]).then(
        () => undefined,
      ),
  };
};
