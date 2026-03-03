import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { Request, Response } from "express";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ANCHORMEM_SERVER_INFO, createMcpServer } from "./app/createMcpServer.js";
import { createRuntime } from "./app/createRuntime.js";

interface StatefulSession {
  server: McpServer;
  transport: StreamableHTTPServerTransport;
}

function jsonRpcError(
  res: Response,
  status: number,
  code: number,
  message: string,
): void {
  res.status(status).json({
    jsonrpc: "2.0",
    error: {
      code,
      message,
    },
    id: null,
  });
}

function methodNotAllowed(res: Response): void {
  jsonRpcError(res, 405, -32000, "Method not allowed.");
}

function headerValue(request: Request, name: string): string | undefined {
  const value = request.headers[name.toLowerCase()];
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

async function main(): Promise<void> {
  const runtime = createRuntime();
  const app = createMcpExpressApp({ host: runtime.config.httpHost });
  const sessions = new Map<string, StatefulSession>();

  app.get("/healthz", (_request, response) => {
    response.json({
      status: "ok",
      version: ANCHORMEM_SERVER_INFO.version,
      httpMode: runtime.config.httpMode,
      embeddingEnabled: runtime.providerCapabilities.embeddingEnabled,
      extractionEnabled: runtime.providerCapabilities.extractionEnabled,
      remoteInferenceMode: runtime.providerCapabilities.remoteInferenceMode,
    });
  });

  if (runtime.config.httpMode === "stateless" || runtime.config.httpMode === "both") {
    app.post("/mcp/stateless", async (request, response) => {
      try {
        const server = createMcpServer(runtime.service);
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: undefined,
        });

        response.on("close", () => {
          void transport.close();
          void server.close();
        });

        await server.connect(transport);
        await transport.handleRequest(request, response, request.body);
      } catch (error) {
        console.error("[AnchorMem] Error handling stateless MCP request:", error);
        if (!response.headersSent) {
          jsonRpcError(response, 500, -32603, "Internal server error");
        }
      }
    });

    app.get("/mcp/stateless", (_request, response) => {
      methodNotAllowed(response);
    });

    app.delete("/mcp/stateless", (_request, response) => {
      methodNotAllowed(response);
    });
  }

  if (runtime.config.httpMode === "stateful" || runtime.config.httpMode === "both") {
    app.post("/mcp", async (request, response) => {
      const sessionId = headerValue(request, "mcp-session-id");

      try {
        if (sessionId) {
          const existing = sessions.get(sessionId);
          if (!existing) {
            jsonRpcError(response, 404, -32001, "Unknown MCP session.");
            return;
          }

          await existing.transport.handleRequest(request, response, request.body);
          return;
        }

        if (!isInitializeRequest(request.body)) {
          jsonRpcError(
            response,
            400,
            -32000,
            "Bad Request: No valid session ID provided",
          );
          return;
        }

        const server = createMcpServer(runtime.service);
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          onsessioninitialized: (initializedSessionId) => {
            sessions.set(initializedSessionId, { server, transport });
          },
        });

        transport.onclose = () => {
          const closingSessionId = transport.sessionId;
          if (closingSessionId) {
            sessions.delete(closingSessionId);
          }
          void server.close();
        };

        await server.connect(transport);
        await transport.handleRequest(request, response, request.body);
      } catch (error) {
        console.error("[AnchorMem] Error handling stateful MCP POST:", error);
        if (!response.headersSent) {
          jsonRpcError(response, 500, -32603, "Internal server error");
        }
      }
    });

    app.get("/mcp", async (request, response) => {
      const sessionId = headerValue(request, "mcp-session-id");
      if (!sessionId) {
        jsonRpcError(response, 400, -32000, "Missing MCP session ID.");
        return;
      }

      const existing = sessions.get(sessionId);
      if (!existing) {
        jsonRpcError(response, 404, -32001, "Unknown MCP session.");
        return;
      }

      try {
        await existing.transport.handleRequest(request, response);
      } catch (error) {
        console.error("[AnchorMem] Error handling stateful MCP GET:", error);
        if (!response.headersSent) {
          jsonRpcError(response, 500, -32603, "Internal server error");
        }
      }
    });

    app.delete("/mcp", async (request, response) => {
      const sessionId = headerValue(request, "mcp-session-id");
      if (!sessionId) {
        jsonRpcError(response, 400, -32000, "Missing MCP session ID.");
        return;
      }

      const existing = sessions.get(sessionId);
      if (!existing) {
        jsonRpcError(response, 404, -32001, "Unknown MCP session.");
        return;
      }

      try {
        await existing.transport.handleRequest(request, response);
      } catch (error) {
        console.error("[AnchorMem] Error handling stateful MCP DELETE:", error);
        if (!response.headersSent) {
          jsonRpcError(response, 500, -32603, "Internal server error");
        }
      }
    });
  }

  const listener = app.listen(runtime.config.httpPort, runtime.config.httpHost, () => {
    const address = listener.address() as AddressInfo | null;
    if (address) {
      console.warn(
        `[AnchorMem] HTTP server listening on http://${runtime.config.httpHost}:${address.port}`,
      );
    }
  });

  const shutdown = () => {
    for (const session of sessions.values()) {
      void session.transport.close();
      void session.server.close();
    }
    sessions.clear();
    runtime.close();
    listener.close();
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
