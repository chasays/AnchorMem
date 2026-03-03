import path from "node:path";
import os from "node:os";
import { mkdtempSync, rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

function getStructuredContent(result: {
  structuredContent?: Record<string, unknown>;
  toolResult?: unknown;
  content?: unknown;
}): Record<string, unknown> {
  if (!result.structuredContent) {
    throw new Error("Expected structuredContent in tool result.");
  }

  return result.structuredContent;
}

function getTextContent(result: {
  content?: unknown;
  toolResult?: unknown;
  structuredContent?: Record<string, unknown>;
}): Array<{ type: string; text?: string }> {
  return (result.content ?? []) as Array<{ type: string; text?: string }>;
}

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("MCP stdio server", () => {
  it("registers and serves the four memory tools over stdio", async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "anchormem-mcp-"));
    tempDirs.push(dir);
    const dbPath = path.join(dir, "memory.db");

    const client = new Client({
      name: "test-client",
      version: "0.1.0",
    });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ["--import", "tsx", "src/server.ts"],
      cwd: path.resolve(process.cwd()),
      env: {
        ...process.env,
        MEMORY_DB_PATH: dbPath,
      } as Record<string, string>,
      stderr: "pipe",
    });

    await client.connect(transport);

    const tools = await client.listTools();
    const toolMap = new Map(tools.tools.map((tool) => [tool.name, tool]));
    expect([...toolMap.keys()]).toEqual(
      expect.arrayContaining([
        "write_memory",
        "read_memory",
        "forget_memory",
        "export_memory",
      ]),
    );
    expect(toolMap.get("write_memory")?.outputSchema).toBeDefined();
    expect(toolMap.get("read_memory")?.outputSchema).toBeDefined();
    expect(toolMap.get("forget_memory")?.outputSchema).toBeDefined();
    expect(toolMap.get("export_memory")?.outputSchema).toBeDefined();

    const writeResult = await client.callTool({
      name: "write_memory",
      arguments: {
        kind: "episode",
        content: "Hello from stdio MCP.",
      },
    });
    const writePayload = getStructuredContent(writeResult);
    expect(writePayload.kind).toBe("episode");
    expect(getTextContent(writeResult)[0]).toMatchObject({
      type: "text",
      text: expect.stringContaining("Stored"),
    });

    const readResult = await client.callTool({
      name: "read_memory",
      arguments: {
        query: "stdio",
      },
    });
    const readPayload = getStructuredContent(readResult);
    expect(readPayload.total).toBe(1);
    expect(getTextContent(readResult)[0]).toMatchObject({
      type: "text",
      text: expect.stringContaining("Found"),
    });

    await client.close();
  });
});
