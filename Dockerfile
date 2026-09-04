FROM node:24-bookworm-slim AS builder

RUN npm install --global pnpm@11.24.0
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json tsconfig.build.json ./
COPY src ./src

RUN pnpm install --frozen-lockfile
RUN pnpm build
RUN pnpm prune --prod

FROM node:24-bookworm-slim

ENV NODE_ENV=production

ARG MCP_SERVER_NAME=io.github.lukegskw/mcp-typescript-starter
LABEL io.modelcontextprotocol.server.name="${MCP_SERVER_NAME}"

RUN groupadd --gid 10001 mcp \
    && useradd --create-home --uid 10001 --gid 10001 mcp
WORKDIR /app

COPY --from=builder --chown=mcp:mcp /app/node_modules ./node_modules
COPY --from=builder --chown=mcp:mcp /app/dist ./dist
COPY --from=builder --chown=mcp:mcp /app/package.json ./package.json

USER mcp
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --retries=3 --start-period=10s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

ENTRYPOINT ["node", "dist/main.js"]
