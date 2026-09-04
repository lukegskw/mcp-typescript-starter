import { type McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

const metadataSchema = z
  .record(z.string().min(1).max(64), z.string().max(1_024))
  .refine(
    (metadata) => Object.keys(metadata).length <= 20,
    "metadata cannot contain more than 20 entries",
  )
  .describe(
    "Optional string metadata to echo unchanged; accepts at most 20 entries with keys up to 64 characters and values up to 1,024 characters.",
  );

export const echoInputSchema = z
  .object({
    message: z
      .string()
      .min(1)
      .max(10_000)
      .describe(
        "Non-empty message to echo unchanged, up to 10,000 characters.",
      ),
    metadata: metadataSchema.optional(),
  })
  .strict();

export const echoOutputSchema = z
  .object({
    message: z
      .string()
      .describe("The validated message supplied by the caller."),
    metadata: metadataSchema.optional(),
  })
  .strict();

export const registerEchoTool = (server: McpServer): void => {
  server.registerTool(
    "echo",
    {
      title: "Echo",
      description:
        "Echo a validated message and optional string metadata without external side effects. Use this example tool to verify MCP connectivity and structured responses; it does not persist data or contact external services.",
      inputSchema: echoInputSchema,
      outputSchema: echoOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    (input) => {
      const output = {
        message: input.message,
        ...(input.metadata === undefined ? {} : { metadata: input.metadata }),
      };
      return {
        content: [{ type: "text", text: JSON.stringify(output, null, 2) }],
        structuredContent: output,
      };
    },
  );
};
