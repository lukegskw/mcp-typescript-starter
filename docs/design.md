# MCP TypeScript Starter — Design

Status: accepted for implementation on 2026-08-27.

## Understanding summary

- Build a new standalone repository named `mcp-typescript-starter`, leaving its
  source application unchanged.
- Provide a production-conscious but minimal foundation for implementing an MCP
  server in TypeScript.
- Demonstrate one MCP primitive: a typed `echo` tool with structured input and
  output.
- Support local stdio and stateless Streamable HTTP transports.
- Retain the source application's strongest generic foundations: strict
  TypeScript, Zod validation, Vitest, linting, formatting, graceful shutdown,
  hardened container packaging, and GitHub Actions.
- Use Hono and the current modular MCP TypeScript SDK for HTTP rather than
  inheriting the source application's Express and version-1 SDK wiring.
- Publish multi-architecture container images to GHCR from the default branch
  and version tags.

## Purpose and audience

The repository is a clone-and-customize starter for TypeScript developers who
want a small MCP server with sound defaults. It should teach the important MCP
boundaries without introducing a second application framework or a fictional
business domain.

After cloning, a maintainer should be able to run the echo tool, inspect a
complete test, replace the example with domain tools, and deploy the result
locally or as a private HTTP service.

## Assumptions

- Node.js 24 or newer, pnpm, ESM, and the MIT license are the baseline.
- The package is private and is distributed as source and a GHCR image, not as
  an npm library.
- The Git repository is public and should be documented for outside users and
  contributors, even though the npm package is marked private.
- The HTTP endpoint is unauthenticated in the first release and is suitable only
  for loopback, a trusted private network, a VPN, or a protected reverse proxy.
- Authentication is a planned enhancement, not a partially implemented feature.
- The server handles modest internal MCP traffic. It does not include rate
  limiting, distributed session coordination, or autoscaling infrastructure.
- Requests perform bounded in-memory work and no application data persists after
  a request.
- Reliability comes from validation, deterministic behavior, graceful shutdown,
  health checks, tests, and CI. Clustering and durable recovery are out of scope.
- Maintainers own and customize tool schemas directly. Compatibility of the
  example echo API is not guaranteed after customization.
- Repository-owner-specific documentation uses neutral placeholders until a
  remote is configured.

## Explicit non-goals

- Application-specific integrations or domain functionality.
- MCP resources or prompts in the initial example.
- Authentication, authorization, public-internet hardening, or OAuth.
- Database access, persistence, queues, caching, or external API integrations.
- A generic tool registry, dependency-injection framework, or plugin system.
- npm package publication.

## Architecture

Use small, explicit modules with shallow boundaries:

```text
src/
  config.ts
  main.ts
  server.ts
  tools/
    echo.ts
  transports/
    http.ts
    index.ts
    stdio.ts
```

`server.ts` constructs an `McpServer` and registers tools. Each tool module owns
its Zod input/output schemas, metadata, and handler. Transport modules know how
to expose a server factory but do not know the behavior of individual tools.

The alternative single-file design was rejected because users would need to
refactor before adding real tools. A generic registry framework was rejected
because it would teach a custom abstraction in addition to MCP.

## Configuration

The initial environment surface is intentionally small:

- `MCP_TRANSPORT`: `stdio` or `streamable-http`; defaults to `stdio`.
- `MCP_HOST`: HTTP bind address; defaults to `127.0.0.1`.
- `MCP_PORT`: HTTP port; defaults to `3000`.
- `MCP_ALLOWED_HOSTS`: optional comma-separated hostname allowlist. It is
  required by the Compose example when binding to all interfaces and is applied
  to Host and Origin validation.

`--transport stdio|streamable-http` may override the environment. Invalid
configuration fails during startup with a concise stderr message.

## MCP server and echo tool

The server identifies itself as `mcp-typescript-starter`. The echo tool uses
strict Zod input and output schemas. Its input contains a required bounded
message and optional bounded string metadata. Metadata has bounded entry count,
key length, and value length so request and response work remains predictable.

The result repeats the validated fields in both human-readable text content and
typed `structuredContent`. The handler is deterministic, performs no I/O, and
has read-only, non-destructive, idempotent, closed-world annotations.

Adding a tool means adding a module and one explicit registration call in
`server.ts`. No global registry or reflection is introduced.

## Transport data flow

```text
MCP client
    |
    +-- stdio --> one McpServer for the process
    |
    +-- HTTP --> Hono application
                   |
                   +-- GET /healthz
                   |
                   +-- POST /mcp
                          |
                          +-- createMcpHandler(createMcpServer)
                                creates a server per request
```

The HTTP path uses `createMcpHonoApp()` with the SDK's Web-standard MCP handler.
`@hono/node-server` binds it on Node.js and exposes the underlying listener for
shutdown. The request-scoped server architecture is stateless and horizontally
replicable without coordination.

The health endpoint reports process readiness without exposing configuration.
Unsupported MCP methods return method-not-allowed responses.

## Errors, security, and reliability

The MCP SDK handles schema validation failures. A small success-result helper
keeps text and structured output consistent. Unexpected handler failures become
generic MCP error results; stack traces and internal exception details are never
returned to clients.

Logs and startup errors use stderr exclusively because stdout belongs to the
stdio protocol. Inputs and HTTP bodies are bounded. There is no permissive CORS
policy and no authentication in the initial release.

HTTP binds to loopback by default. The SDK's Hono adapter provides Host and
Origin validation plus bounded JSON parsing. Binding to `0.0.0.0` requires an
explicit hostname allowlist in the provided deployment example. Documentation
must prominently state that these protections do not make an unauthenticated
endpoint safe for the public internet.

SIGINT and SIGTERM trigger idempotent graceful shutdown. The HTTP listener stops
accepting connections and the MCP handler closes in-flight instances. Stdio
closes its server cleanly. Shutdown failures produce a nonzero exit.

## Testing strategy

- Configuration unit tests cover defaults, valid overrides, and invalid values.
- MCP tests use the SDK's in-memory client/transport pair to inspect tool
  metadata, call the echo tool, validate structured output, and reject invalid
  input.
- Hono route tests call the Web-standard request interface directly to verify
  `/healthz`, `/mcp`, body limits, and method restrictions without reserving a
  port.
- One Node adapter integration test binds an ephemeral port and verifies listener
  startup and shutdown.
- Container metadata tests protect the non-root, read-only-compatible image and
  publication contract.

All tests are deterministic, local, and parallel-safe. CI runs formatting,
linting, strict typechecking, tests, and a production build before the container
job can publish.

## Packaging and documentation

The repository includes:

```text
.github/workflows/
docs/design.md
src/
tests/
.dockerignore
.env.example
.gitignore
Dockerfile
LICENSE
README.md
SECURITY.md
compose.example.yaml
eslint.config.js
package.json
pnpm-lock.yaml
tsconfig.json
tsconfig.build.json
```

The multi-stage Docker build installs from the frozen lockfile, compiles the
application, prunes development dependencies, and copies only runtime artifacts
into a non-root Node.js image. The Compose example applies a read-only root
filesystem, drops Linux capabilities, enables `no-new-privileges`, configures an
allowed-host list, and uses `/healthz` for health checks.

GitHub Actions gates a multi-architecture GHCR build on quality checks. Images
are published for the default branch and semantic version tags, but never from a
pull request.

The README follows the proven structure of the source repository's README,
adapted to the starter rather than copied mechanically:

1. Title, TypeScript/CI/container/license badges, and concise introduction.
2. Navigation.
3. About.
4. Features.
5. MCP tools, including the echo input/output contract and example.
6. Tech stack.
7. Installation, covering Compose, Docker, and local Node.js workflows.
8. Configuration, including a complete environment-variable table.
9. MCP client setup for Streamable HTTP and local stdio clients.
10. Customizing the starter and adding another tool.
11. Verification.
12. Limitations, prominently including the unauthenticated HTTP boundary.
13. Contributing.
14. License.

The public-repository Contributing section welcomes changes and gives the exact
pre-pull-request verification commands: frozen dependency installation,
formatting, linting, typechecking, tests, production build, and local container
build. It also states contribution invariants: preserve strict typing, bounded
validation, structured MCP results, stdout protocol purity, transport security
defaults, deterministic tests, and documentation for user-visible behavior.

`SECURITY.md` describes private vulnerability disclosure and the deployment
boundary.

## Risks and mitigations

- **MCP SDK evolution:** use its current public modular APIs, freeze exact
  dependency resolution in `pnpm-lock.yaml`, and exercise both transports in CI.
- **Accidental public exposure:** bind to loopback by default, require allowlists
  in the Compose example, and repeat the authentication boundary in README and
  security documentation.
- **Starter overengineering:** retain one tool and explicit registration; defer
  registries, persistence, auth, and observability until a real use case needs
  them.
- **Template identity leakage:** remove all source-application-specific names,
  fixtures, documentation, dependencies, paths, and container metadata.

## Decision log

1. Use a production-conscious minimal starter rather than a bare tutorial or a
   full application platform.
2. Create a standalone sibling repository and leave the source application
   unchanged.
3. Demonstrate tools only, with one structured echo tool.
4. Support stdio and stateless Streamable HTTP.
5. Keep HTTP unauthenticated initially and record authentication as a future
   enhancement.
6. Distribute source and GHCR images; keep the npm package private.
7. Publish multi-architecture images only after quality checks succeed.
8. Use small explicit modules instead of a single file or custom tool framework.
9. Construct one stdio server per process and one HTTP MCP server per request.
10. Add `/healthz` for container and deployment checks.
11. Bind HTTP to loopback by default and sanitize client-visible failures.
12. Use Hono instead of Express.
13. Use the current modular MCP SDK and Web-standard handler rather than copying
    the source repository's version-1 transport wiring.
14. Prefer Web-standard in-process HTTP tests, with one real Node listener test.
15. Keep all tests local and deterministic.
16. Treat the Git repository as public and retain the source README's overall
    public-project structure, including badges, navigation, verification,
    limitations, contributing, and license sections.

## Primary references

- [MCP TypeScript SDK server guide](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/server.md)
- [MCP TypeScript SDK HTTP guide](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/serving/http.md)
- [MCP Hono adapter](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/packages/middleware/hono/src/hono.ts)
- [Hono Web Standards](https://hono.dev/docs/concepts/web-standard)
- [Hono on Node.js](https://hono.dev/docs/getting-started/nodejs)
