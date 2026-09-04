import { access, readFile } from "node:fs/promises";
import { constants } from "node:fs";
import { resolve } from "node:path";

const projectRoot =
  process.argv[2] === undefined
    ? resolve(import.meta.dirname, "..")
    : resolve(process.argv[2]);
const semanticVersionPattern =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/;

const check = (condition, message) => {
  if (!condition) {
    throw new Error(message);
  }
};

const fileExists = async (relativePath) => {
  try {
    await access(resolve(projectRoot, relativePath), constants.F_OK);
    return true;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return false;
    }
    throw error;
  }
};

const readJson = async (relativePath) =>
  JSON.parse(await readFile(resolve(projectRoot, relativePath), "utf8"));

const readText = (relativePath) =>
  readFile(resolve(projectRoot, relativePath), "utf8");

const nonEmptyString = (value) =>
  typeof value === "string" && value.trim() !== "";

const repositoryIdentity = (repository, label) => {
  const candidate =
    typeof repository === "string" ? repository : repository?.url;
  check(nonEmptyString(candidate), `${label} must define a repository URL`);

  const normalized = candidate.replace(/^git\+/, "").replace(/\.git$/, "");
  let url;
  try {
    url = new URL(normalized);
  } catch {
    throw new Error(`${label} repository must be a valid GitHub URL`);
  }

  const parts = url.pathname.split("/").filter(Boolean);
  check(
    url.hostname === "github.com" && parts.length === 2,
    `${label} repository must identify one GitHub owner/repository pair`,
  );
  return {
    slug: `${parts[0]}/${parts[1]}`,
    url: `https://github.com/${parts[0]}/${parts[1]}`,
  };
};

const executableCount = (bin) => {
  if (typeof bin === "string" && bin !== "") {
    return 1;
  }
  if (typeof bin === "object" && bin !== null && !Array.isArray(bin)) {
    return Object.values(bin).filter(nonEmptyString).length;
  }
  return 0;
};

const validateGeminiManifest = (manifest, packageMetadata) => {
  check(
    manifest.version === packageMetadata.version,
    "gemini-extension.json version must match package.json",
  );
  check(nonEmptyString(manifest.name), "Gemini extension name is required");
  check(
    manifest.name !== "example-mcp",
    "Replace the example Gemini extension name before enabling releases",
  );
  check(
    nonEmptyString(manifest.description) &&
      !/replace this|example mcp/iu.test(manifest.description),
    "Gemini extension must contain a project-specific description",
  );

  const servers = Object.values(manifest.mcpServers ?? {});
  check(
    servers.length > 0,
    "Gemini extension must define at least one MCP server",
  );
  check(
    servers.some(
      (server) =>
        server?.command === "npx" &&
        Array.isArray(server.args) &&
        server.args.includes(`${packageMetadata.name}@latest`),
    ),
    `Gemini extension must launch ${packageMetadata.name}@latest with npx`,
  );

  const configuredSettings = new Map(
    (manifest.settings ?? []).map((setting) => [setting?.envVar, setting]),
  );
  for (const server of servers) {
    for (const value of Object.values(server?.env ?? {})) {
      if (typeof value !== "string") {
        continue;
      }
      const substitution = /^\$\{([A-Z][A-Z0-9_]*)\}$/.exec(value);
      if (substitution === null) {
        continue;
      }
      const environmentName = substitution[1];
      const setting = configuredSettings.get(environmentName);
      check(
        setting !== undefined,
        `Gemini environment variable ${environmentName} must have a matching setting`,
      );
      if (/(?:KEY|PASSWORD|SECRET|TOKEN)$/u.test(environmentName)) {
        check(
          setting.sensitive === true,
          `Gemini setting ${environmentName} must be marked sensitive`,
        );
      }
    }
  }
};

const packageMetadata = await readJson("package.json");
check(
  semanticVersionPattern.test(packageMetadata.version),
  "package.json must contain a semantic version",
);

if (!(await fileExists("server.json"))) {
  check(
    packageMetadata.private === true,
    "server.json is required before a publishable package can be released",
  );
  const [serverExample, geminiExample] = await Promise.all([
    readJson("server.example.json"),
    readJson("gemini-extension.example.json"),
  ]);
  check(
    serverExample.version === packageMetadata.version,
    "server.example.json version must match package.json",
  );
  check(
    geminiExample.version === packageMetadata.version,
    "gemini-extension.example.json version must match package.json",
  );
  process.stdout.write(
    `Starter distribution templates are valid at version ${packageMetadata.version}; publishing remains disabled\n`,
  );
  process.exit(0);
}

const serverMetadata = await readJson("server.json");
const [dockerfile, composeExample] = await Promise.all(
  ["Dockerfile", "compose.example.yaml"].map(readText),
);
for (const [label, contents] of [
  ["Dockerfile", dockerfile],
  ["compose.example.yaml", composeExample],
]) {
  check(
    !contents.includes("mcp-typescript-starter"),
    `${label} still contains the starter identity`,
  );
}
check(
  packageMetadata.private !== true,
  "Remove private: true from package.json before enabling releases",
);
check(
  executableCount(packageMetadata.bin) > 0,
  "package.json must expose at least one executable",
);
check(
  Array.isArray(packageMetadata.files) &&
    ["dist", "README.md", "LICENSE", "server.json"].every((entry) =>
      packageMetadata.files.includes(entry),
    ),
  "package.json files must include dist, README.md, LICENSE, and server.json",
);
check(
  nonEmptyString(packageMetadata.mcpName),
  "package.json must define mcpName",
);
check(
  !["mcp-typescript-starter", "@example/example-mcp"].includes(
    packageMetadata.name,
  ),
  "Replace the starter npm package name before enabling releases",
);
check(
  packageMetadata.mcpName === serverMetadata.name,
  "package.json mcpName must match server.json name",
);
check(
  serverMetadata.version === packageMetadata.version,
  "server.json version must match package.json",
);
check(nonEmptyString(serverMetadata.title), "server.json title is required");
check(
  nonEmptyString(serverMetadata.description) &&
    !/replace this|example mcp/iu.test(serverMetadata.description),
  "server.json must contain a project-specific description",
);

const packageRepository = repositoryIdentity(
  packageMetadata.repository,
  "package.json",
);
const serverRepository = repositoryIdentity(
  serverMetadata.repository,
  "server.json",
);
check(
  serverMetadata.repository?.source === "github",
  'server.json repository source must be "github"',
);
check(
  packageRepository.slug === serverRepository.slug,
  "package.json and server.json repositories must match",
);
check(
  !/(?:^|\/)(?:example|mcp-typescript-starter)(?:\/|$)/u.test(
    packageRepository.slug,
  ),
  "Replace the starter repository identity before enabling releases",
);
const [repositoryOwner] = packageRepository.slug.split("/");
check(
  serverMetadata.name.startsWith(`io.github.${repositoryOwner}/`) &&
    serverMetadata.name.split("/").length === 2,
  "MCP Registry name must use the GitHub owner namespace",
);
check(
  dockerfile.includes("io.modelcontextprotocol.server.name") &&
    dockerfile.includes(serverMetadata.name),
  "Dockerfile MCP server label must match server.json name",
);
check(
  composeExample.includes(`ghcr.io/${packageRepository.slug}:latest`),
  "Compose image must match the GitHub repository",
);
check(
  nonEmptyString(packageMetadata.homepage) &&
    !packageMetadata.homepage.includes("mcp-typescript-starter"),
  "Replace the starter homepage before enabling releases",
);
check(
  nonEmptyString(packageMetadata.bugs?.url) &&
    !packageMetadata.bugs.url.includes("mcp-typescript-starter"),
  "Replace the starter bugs URL before enabling releases",
);
if (process.env.GITHUB_REPOSITORY !== undefined) {
  check(
    process.env.GITHUB_REPOSITORY === packageRepository.slug,
    `Repository metadata must match ${process.env.GITHUB_REPOSITORY}`,
  );
}

check(
  Array.isArray(serverMetadata.packages),
  "server.json must contain a packages array",
);
const npmPackages = serverMetadata.packages.filter(
  (entry) => entry?.registryType === "npm",
);
const ociPackages = serverMetadata.packages.filter(
  (entry) => entry?.registryType === "oci",
);
check(npmPackages.length === 1, "server.json must define one npm package");
check(ociPackages.length === 1, "server.json must define one OCI package");
check(
  npmPackages[0].identifier === packageMetadata.name,
  "MCP Registry npm identifier must match package.json name",
);
check(
  npmPackages[0].version === packageMetadata.version,
  "MCP Registry npm version must match package.json",
);
check(
  ociPackages[0].identifier ===
    `ghcr.io/${packageRepository.slug}:${packageMetadata.version}`,
  "MCP Registry OCI identifier must match the GitHub repository and package version",
);

if (await fileExists("gemini-extension.json")) {
  validateGeminiManifest(
    await readJson("gemini-extension.json"),
    packageMetadata,
  );
}

process.stdout.write(
  `Distribution metadata is consistent for ${packageMetadata.name}@${packageMetadata.version}\n`,
);
