import path from "node:path";
import os from "node:os";
import { mkdtempSync, rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

function parseToolPayload(result: {
  content?: unknown;
  toolResult?: unknown;
}): Record<string, unknown> {
  if ("content" in result && result.content) {
    const content = result.content as Array<{ text: string }>;
    return JSON.parse(content[0]!.text);
  }

  if ("toolResult" in result && result.toolResult) {
    return result.toolResult as Record<string, unknown>;
  }

  throw new Error("Tool result did not include readable content.");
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
    expect(tools.tools.map((tool) => tool.name)).toEqual(
      expect.arrayContaining([
        "write_memory",
        "read_memory",
        "forget_memory",
        "export_memory",
      ]),
    );

    const writeResult = await client.callTool({
      name: "write_memory",
      arguments: {
        kind: "episode",
        content: "Hello from stdio MCP.",
      },
    });
    const writePayload = parseToolPayload(writeResult);
    expect(writePayload.kind).toBe("episode");

    const readResult = await client.callTool({
      name: "read_memory",
      arguments: {
        query: "stdio",
      },
    });
    const readPayload = parseToolPayload(readResult);
    expect(readPayload.total).toBe(1);

    await client.close();
  });
});
