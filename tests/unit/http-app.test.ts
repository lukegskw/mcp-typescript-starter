import { afterEach, describe, expect, it } from "vitest";

import {
  createHttpApplication,
  type HttpApplication,
} from "../../src/index.js";

const applications: HttpApplication[] = [];

const createApplication = (): HttpApplication => {
  const application = createHttpApplication({
    transport: "streamable-http",
    host: "127.0.0.1",
    port: 3000,
  });
  applications.push(application);
  return application;
};

afterEach(async () => {
  await Promise.all(applications.splice(0).map((app) => app.close()));
});

describe("HTTP application", () => {
  it("reports health without exposing configuration", async () => {
    const { app } = createApplication();
    const response = await app.request("/healthz", {
      headers: { host: "localhost" },
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("rejects unsupported MCP methods", async () => {
    const { app } = createApplication();

    expect(
      (
        await app.request("/mcp", {
          method: "GET",
          headers: { host: "localhost" },
        })
      ).status,
    ).toBe(405);
    expect(
      (
        await app.request("/mcp", {
          method: "DELETE",
          headers: { host: "localhost" },
        })
      ).status,
    ).toBe(405);
  });

  it("rejects untrusted browser origins", async () => {
    const { app } = createApplication();
    const response = await app.request("/healthz", {
      headers: {
        host: "localhost",
        origin: "https://attacker.example",
      },
    });

    expect(response.status).toBe(403);
  });

  it("rejects oversized MCP request bodies", async () => {
    const { app } = createApplication();
    const response = await app.request("/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        host: "localhost",
      },
      body: JSON.stringify({ padding: "x".repeat(1024 * 1024) }),
    });

    expect(response.status).toBe(413);
  });
});
