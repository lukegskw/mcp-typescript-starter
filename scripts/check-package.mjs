import { execFileSync } from "node:child_process";
import { constants } from "node:fs";
import { access, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";

import { Client } from "@modelcontextprotocol/client";
import {
  StdioClientTransport,
  getDefaultEnvironment,
} from "@modelcontextprotocol/client/stdio";

const projectRoot = resolve(import.meta.dirname, "..");
const packageMetadata = JSON.parse(
  await readFile(join(projectRoot, "package.json"), "utf8"),
);

if (
  typeof packageMetadata.name !== "string" ||
  typeof packageMetadata.version !== "string"
) {
  throw new Error("package.json must contain name and version metadata");
}

const binEntries =
  typeof packageMetadata.bin === "string"
    ? [[packageMetadata.name.split("/").at(-1), packageMetadata.bin]]
    : typeof packageMetadata.bin === "object" && packageMetadata.bin !== null
      ? Object.entries(packageMetadata.bin)
      : [];
const binEntry = binEntries.find(
  ([name, path]) => typeof name === "string" && typeof path === "string",
);
if (binEntry === undefined) {
  throw new Error("package.json must expose at least one executable");
}
const [binName] = binEntry;

const npmEnvironment = { ...process.env };
for (const name of [
  "npm_config_manage_package_manager_versions",
  "npm_config_npm_globalconfig",
  "npm_config_verify_deps_before_run",
  "npm_config__jsr_registry",
]) {
  delete npmEnvironment[name];
}

const temporaryDirectory = await mkdtemp(join(tmpdir(), "mcp-package-"));

try {
  const packOutput = execFileSync(
    "npm",
    ["pack", "--json", "--pack-destination", temporaryDirectory],
    { cwd: projectRoot, encoding: "utf8", env: npmEnvironment },
  );
  const packed = JSON.parse(packOutput);
  const filename = packed[0]?.filename;
  if (typeof filename !== "string") {
    throw new Error("npm pack did not return a tarball filename");
  }

  const installDirectory = join(temporaryDirectory, "install");
  const runDirectory = join(temporaryDirectory, "run");
  await Promise.all([mkdir(installDirectory), mkdir(runDirectory)]);
  execFileSync(
    "npm",
    [
      "install",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--no-package-lock",
      "--prefix",
      installDirectory,
      join(temporaryDirectory, filename),
    ],
    { cwd: runDirectory, stdio: "pipe", env: npmEnvironment },
  );

  const executableName =
    process.platform === "win32" ? `${binName}.cmd` : binName;
  const executable = join(
    installDirectory,
    "node_modules",
    ".bin",
    executableName,
  );
  await access(
    executable,
    process.platform === "win32" ? constants.F_OK : constants.X_OK,
  );

  const transport = new StdioClientTransport({
    command: executable,
    cwd: runDirectory,
    env: getDefaultEnvironment(),
    stderr: "pipe",
  });
  let serverErrors = "";
  transport.stderr?.on("data", (chunk) => {
    serverErrors += String(chunk);
  });

  const client = new Client({ name: "package-smoke-test", version: "1.0.0" });
  try {
    await client.connect(transport);
    const serverVersion = client.getServerVersion();
    if (serverVersion?.version !== packageMetadata.version) {
      throw new Error(
        `MCP server version ${String(serverVersion?.version)} does not match package version ${packageMetadata.version}`,
      );
    }
    const tools = await client.listTools();
    if (tools.tools.length === 0) {
      throw new Error("The packaged MCP server did not expose any tools");
    }
  } catch (error) {
    if (serverErrors !== "") {
      process.stderr.write(serverErrors);
    }
    throw error;
  } finally {
    await client.close();
  }

  process.stdout.write(
    `Package smoke test passed for ${packageMetadata.name}@${packageMetadata.version} (${basename(executable)})\n`,
  );
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
