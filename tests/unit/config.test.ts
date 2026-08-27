import { describe, expect, it } from "vitest";

import { commandLineTransport, loadConfig } from "../../src/index.js";

describe("configuration", () => {
  it("uses secure local defaults", () => {
    expect(loadConfig({})).toEqual({
      transport: "stdio",
      host: "127.0.0.1",
      port: 3000,
    });
  });

  it("parses HTTP configuration and its hostname allowlist", () => {
    expect(
      loadConfig({
        MCP_TRANSPORT: "streamable-http",
        MCP_HOST: "0.0.0.0",
        MCP_PORT: "8100",
        MCP_ALLOWED_HOSTS: "localhost, starter.internal",
      }),
    ).toEqual({
      transport: "streamable-http",
      host: "0.0.0.0",
      port: 8100,
      allowedHosts: ["localhost", "starter.internal"],
    });
  });

  it("requires an allowlist when binding beyond loopback", () => {
    expect(() => loadConfig({ MCP_HOST: "0.0.0.0" })).toThrow(
      "MCP_ALLOWED_HOSTS is required",
    );
  });

  it("accepts a command-line transport override", () => {
    expect(commandLineTransport(["--transport", "streamable-http"])).toBe(
      "streamable-http",
    );
    expect(commandLineTransport([])).toBeUndefined();
    expect(() => commandLineTransport(["--transport", "invalid"])).toThrow();
  });
});
