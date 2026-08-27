import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { afterEach, describe, expect, it } from "vitest";

import { echoOutputSchema, startHttpTransport } from "../../src/index.js";

const connections: Array<() => Promise<void>> = [];

afterEach(async () => {
  await Promise.all(connections.splice(0).map((close) => close()));
});

describe("Streamable HTTP transport", () => {
  it("serves the echo tool through a real Node listener", async () => {
    const server = await startHttpTransport({
      transport: "streamable-http",
      host: "127.0.0.1",
      port: 0,
    });
    const client = new Client({ name: "http-test", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(
      new URL(`http://127.0.0.1:${String(server.port)}/mcp`),
    );
    await client.connect(transport);
    connections.push(async () => {
      await client.close();
      await server.close();
    });

    const result = await client.callTool({
      name: "echo",
      arguments: { message: "Over HTTP" },
    });

    expect(echoOutputSchema.parse(result.structuredContent)).toEqual({
      message: "Over HTTP",
    });
  });
});
