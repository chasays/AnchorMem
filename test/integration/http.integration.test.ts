import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { startHttpServer, type HttpServerHandle } from "../helpers.js";

const servers: HttpServerHandle[] = [];

afterEach(async () => {
  while (servers.length > 0) {
    await servers.pop()!.stop();
  }
});

describe("HTTP transport", () => {
  it("serves healthz with provider and mode flags", async () => {
    const server = await startHttpServer({ httpMode: "both" });
    servers.push(server);

    const response = await fetch(`http://127.0.0.1:${server.port}/healthz`);
    expect(response.ok).toBe(true);

    const payload = (await response.json()) as Record<string, unknown>;
    expect(payload).toMatchObject({
      status: "ok",
      httpMode: "both",
      embeddingEnabled: false,
      extractionEnabled: false,
      remoteInferenceMode: "off",
    });
  });

  it("supports stateless MCP over streamable HTTP", async () => {
    const server = await startHttpServer({ httpMode: "both" });
    servers.push(server);

    const client = new Client({ name: "http-stateless-client", version: "0.1.0" });
    const transport = new StreamableHTTPClientTransport(
      new URL(`http://127.0.0.1:${server.port}/mcp/stateless`),
    );

    await client.connect(transport);
    const write = await client.callTool({
      name: "write_memory",
      arguments: {
        kind: "episode",
        content: "Hello over stateless HTTP.",
      },
    });

    const writePayload = write.structuredContent as Record<string, unknown> | undefined;
    expect(writePayload?.kind).toBe("episode");

    const read = await client.callTool({
      name: "read_memory",
      arguments: {
        query: "stateless HTTP",
      },
    });
    const readPayload = read.structuredContent as Record<string, unknown> | undefined;
    expect(readPayload?.total).toBe(1);

    await client.close();
  });

  it("supports stateful MCP sessions and explicit termination", async () => {
    const server = await startHttpServer({ httpMode: "both" });
    servers.push(server);

    const client = new Client({ name: "http-stateful-client", version: "0.1.0" });
    const transport = new StreamableHTTPClientTransport(
      new URL(`http://127.0.0.1:${server.port}/mcp`),
    );

    await client.connect(transport);
    expect(transport.sessionId).toBeTruthy();

    const write = await client.callTool({
      name: "write_memory",
      arguments: {
        kind: "episode",
        content: "Hello over stateful HTTP.",
      },
    });
    const writePayload = write.structuredContent as Record<string, unknown> | undefined;
    expect(writePayload?.memoryId).toBeDefined();

    await transport.terminateSession();

    await expect(
      client.callTool({
        name: "read_memory",
        arguments: {
          query: "stateful HTTP",
        },
      }),
    ).rejects.toThrow();

    await client.close();
  });

  it("disables stateful routes when http mode is stateless", async () => {
    const server = await startHttpServer({ httpMode: "stateless" });
    servers.push(server);

    const response = await fetch(`http://127.0.0.1:${server.port}/mcp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({}),
    });

    expect(response.status).toBe(404);
  });

  it("disables stateless routes when http mode is stateful", async () => {
    const server = await startHttpServer({ httpMode: "stateful" });
    servers.push(server);

    const response = await fetch(`http://127.0.0.1:${server.port}/mcp/stateless`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({}),
    });

    expect(response.status).toBe(404);
  });
});
