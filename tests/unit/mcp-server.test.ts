import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { afterEach, describe, expect, it } from "vitest";

import {
  echoOutputSchema,
  SERVER_NAME,
  SERVER_VERSION,
  startStdioTransport,
} from "../../src/index.js";

const connections: Array<() => Promise<void>> = [];

const connect = async (): Promise<Client> => {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  const runningServer = startStdioTransport(serverTransport);
  const client = new Client({ name: "starter-test", version: "1.0.0" });
  await client.connect(clientTransport);
  connections.push(async () => {
    await client.close();
    await runningServer.close();
  });
  return client;
};

afterEach(async () => {
  await Promise.all(connections.splice(0).map((close) => close()));
});

describe("MCP server", () => {
  it("publishes the typed echo tool with safe annotations", async () => {
    const client = await connect();
    expect(client.getServerVersion()).toEqual({
      name: SERVER_NAME,
      version: SERVER_VERSION,
    });
    expect(client.getInstructions()).toContain(
      "Use the echo tool to verify that the MCP connection",
    );
    const tools = await client.listTools();

    expect(tools.tools).toHaveLength(1);
    expect(tools.tools[0]).toMatchObject({
      name: "echo",
      title: "Echo",
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    });
    expect(tools.tools[0]?.description).toContain(
      "without external side effects",
    );
    expect(JSON.stringify(tools.tools[0]?.inputSchema)).toContain(
      "Non-empty message to echo unchanged",
    );
    expect(JSON.stringify(tools.tools[0]?.inputSchema)).toContain(
      "at most 20 entries",
    );
    expect(JSON.stringify(tools.tools[0]?.outputSchema)).toContain(
      "The validated message supplied by the caller.",
    );
    expect(JSON.stringify(tools.tools[0]?.outputSchema)).toContain(
      "at most 20 entries",
    );
  });

  it("echoes validated structured input", async () => {
    const client = await connect();
    const result = await client.callTool({
      name: "echo",
      arguments: {
        message: "Hello, MCP!",
        metadata: { source: "unit-test" },
      },
    });

    expect(echoOutputSchema.parse(result.structuredContent)).toEqual({
      message: "Hello, MCP!",
      metadata: { source: "unit-test" },
    });
    expect(result.content).toEqual([
      {
        type: "text",
        text: JSON.stringify(
          {
            message: "Hello, MCP!",
            metadata: { source: "unit-test" },
          },
          null,
          2,
        ),
      },
    ]);
  });

  it("rejects invalid echo input", async () => {
    const client = await connect();
    const result = await client.callTool({
      name: "echo",
      arguments: { message: "" },
    });

    expect(result.isError).toBe(true);
  });
});
