# AnchorMem HTTP Transport

AnchorMem now exposes MCP over streamable HTTP in addition to stdio.

## Routes

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/healthz` | Runtime and provider capability health check |
| `POST` | `/mcp/stateless` | Stateless MCP endpoint |
| `GET` | `/mcp` | Stateful SSE/session handling |
| `POST` | `/mcp` | Stateful MCP request handling |
| `DELETE` | `/mcp` | Explicit stateful session termination |

## Modes

Configure with `ANCHORMEM_HTTP_MODE`:

- `stateless`: only `/mcp/stateless`
- `stateful`: only `/mcp`
- `both`: both surfaces are enabled

## Stateless vs Stateful

### Stateless

- A new `McpServer` and transport are created per request.
- No session ID is issued.
- Best for simple request/response clients and one-shot calls.

### Stateful

- Each initialized session gets its own `McpServer` and transport.
- The process keeps a session map in memory.
- Clients receive `Mcp-Session-Id` after initialize and reuse it for subsequent calls.
- `DELETE /mcp` explicitly closes the session.

## Session Flow

1. Client sends initialize request to `POST /mcp`.
2. Server creates a new session transport and returns `Mcp-Session-Id`.
3. Client sends subsequent MCP requests with the session header.
4. Client may open `GET /mcp` for stream handling when needed.
5. Client sends `DELETE /mcp` with the session header to terminate.

## Health Check

```bash
curl http://127.0.0.1:3000/healthz
```

Example response:

```json
{
  "status": "ok",
  "version": "0.1.0",
  "httpMode": "both",
  "embeddingEnabled": false,
  "extractionEnabled": false,
  "remoteInferenceMode": "off"
}
```

## Client Example

Stateful MCP client target:

```text
http://127.0.0.1:3000/mcp
```

Stateless MCP client target:

```text
http://127.0.0.1:3000/mcp/stateless
```

## Run

Development:

```bash
npm run dev:http
```

Built server:

```bash
npm run build
npm run start:http
```
