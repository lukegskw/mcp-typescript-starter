import { z } from "zod";

const transportSchema = z.enum(["stdio", "streamable-http"]);

const optionalAllowedHostsSchema = z.preprocess(
  (value) => {
    if (typeof value !== "string" || value.trim() === "") {
      return undefined;
    }
    return value
      .split(",")
      .map((host) => host.trim())
      .filter((host) => host !== "");
  },
  z.array(z.string().min(1)).min(1).optional(),
);

const environmentSchema = z
  .object({
    MCP_TRANSPORT: transportSchema.default("stdio"),
    MCP_HOST: z.string().min(1).default("127.0.0.1"),
    MCP_PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
    MCP_ALLOWED_HOSTS: optionalAllowedHostsSchema,
  })
  .superRefine((value, context) => {
    const loopbackHosts = ["127.0.0.1", "localhost", "::1"];
    if (
      !loopbackHosts.includes(value.MCP_HOST) &&
      value.MCP_ALLOWED_HOSTS === undefined
    ) {
      context.addIssue({
        code: "custom",
        message:
          "MCP_ALLOWED_HOSTS is required when MCP_HOST is not a loopback address",
        path: ["MCP_ALLOWED_HOSTS"],
      });
    }
  });

export type TransportName = z.output<typeof transportSchema>;

export type AppConfig = {
  readonly transport: TransportName;
  readonly host: string;
  readonly port: number;
  readonly allowedHosts?: readonly string[];
};

export const loadConfig = (
  environment: NodeJS.ProcessEnv = process.env,
): AppConfig => {
  const parsed = environmentSchema.parse(environment);
  return {
    transport: parsed.MCP_TRANSPORT,
    host: parsed.MCP_HOST,
    port: parsed.MCP_PORT,
    ...(parsed.MCP_ALLOWED_HOSTS === undefined
      ? {}
      : { allowedHosts: parsed.MCP_ALLOWED_HOSTS }),
  };
};

export const commandLineTransport = (
  arguments_: readonly string[],
): TransportName | undefined => {
  const optionIndex = arguments_.indexOf("--transport");
  if (optionIndex === -1) {
    return undefined;
  }
  return transportSchema.parse(arguments_[optionIndex + 1]);
};
