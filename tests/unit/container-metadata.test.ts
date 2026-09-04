import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import { SERVER_VERSION } from "../../src/version.js";

const readProjectFile = (path: string): Promise<string> =>
  readFile(new URL(`../../${path}`, import.meta.url), "utf8");

describe("container publication metadata", () => {
  it("keeps the hardened image and GHCR publication contract", async () => {
    const [dockerfile, compose, workflow] = await Promise.all([
      readProjectFile("Dockerfile"),
      readProjectFile("compose.example.yaml"),
      readProjectFile(".github/workflows/container.yml"),
    ]);

    expect(dockerfile).toContain("FROM node:24-bookworm-slim");
    expect(dockerfile).toContain("USER mcp");
    expect(dockerfile).not.toContain("COPY .env");
    expect(dockerfile).toContain("io.modelcontextprotocol.server.name");
    expect(dockerfile).toContain('ENTRYPOINT ["node", "dist/main.js"]');
    expect(compose).toContain("read_only: true");
    expect(compose).toContain('cap_drop: ["ALL"]');
    expect(compose).toContain("MCP_ALLOWED_HOSTS");
    expect(compose).toContain("healthcheck:");
    expect(workflow).toContain("linux/amd64,linux/arm64");
    expect(workflow).toContain("packages: write");
    expect(workflow).toContain("needs: quality");
    expect(workflow).toContain("pnpm test:package");
    expect(workflow).toContain("pnpm test:distribution");
    expect(workflow).not.toContain("npm publish");
    expect(workflow).not.toContain('tags: ["v*.*.*"]');
  });

  it("ships an opt-in, identity-neutral release contract", async () => {
    const [
      packageJson,
      serverExample,
      geminiExample,
      distributionCheck,
      releasePreparation,
      workflow,
    ] = await Promise.all([
      readProjectFile("package.json"),
      readProjectFile("server.example.json"),
      readProjectFile("gemini-extension.example.json"),
      readProjectFile("scripts/check-distribution.mjs"),
      readProjectFile("scripts/prepare-release.mjs"),
      readProjectFile(".github/workflows/publish.yml"),
    ]);

    expect(packageJson).toContain(`"version": "${SERVER_VERSION}"`);
    expect(packageJson).toContain('"private": true');
    expect(packageJson).toContain('"mcp-typescript-starter": "dist/main.js"');
    expect(serverExample).toContain('"name": "io.github.example/example-mcp"');
    expect(serverExample).toContain(`"version": "${SERVER_VERSION}"`);
    expect(geminiExample).toContain('"name": "example-mcp"');
    expect(geminiExample).toContain(`"version": "${SERVER_VERSION}"`);
    expect(distributionCheck).toContain("GITHUB_REPOSITORY");
    expect(distributionCheck).toContain("gemini-extension.json");
    expect(releasePreparation).toContain("gemini-extension.json");
    expect(workflow).toContain("MCP_RELEASE_ENABLED");
    expect(workflow).toContain("node scripts/check-distribution.mjs");
    expect(workflow).toContain("Create release tag");
    expect(workflow).toContain("mcp-publisher validate");
    expect(workflow).toContain("npm publish --provenance");
    expect(workflow).not.toContain("caldav");
  });
});
