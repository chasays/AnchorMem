# AnchorMem

Local-first MCP memory server MVP built with `TypeScript`, `SQLite`, and `stdio`.

## What It Does

- Stores persistent memories in a local SQLite database.
- Exposes `write_memory`, `read_memory`, `forget_memory`, and `export_memory` as MCP tools.
- Supports keyword retrieval by default.
- Supports optional semantic indexing and candidate extraction through an OpenAI-compatible API.
- Tracks append-only memory events and provenance links.

## Run It

Requirements:

- Node `20+`
- npm

Install dependencies:

```bash
npm install
```

Start the MCP server:

```bash
npm run dev
```

Build and run the compiled server:

```bash
npm run build
npm start
```

## Environment Variables

- `MEMORY_DB_PATH`
  Default: `./.anchormem/memory.db`
- `REMOTE_INFERENCE_MODE`
  Allowed: `off`, `opt-in`, `always`
  Default: `off`
- `OPENAI_COMPAT_BASE_URL`
  Example: `https://api.openai.com/v1`
- `OPENAI_COMPAT_API_KEY`
- `OPENAI_COMPAT_EMBEDDING_MODEL`
- `OPENAI_COMPAT_EXTRACTION_MODEL`

Remote inference only runs when both conditions are true:

- `REMOTE_INFERENCE_MODE` is `opt-in` or `always`
- the MCP request includes `allowExternalModel: true`

Sensitive content detection warns on:

- email-like strings
- phone-like strings
- API key-like strings
- SSN-like strings

If sensitive content is detected and the request did not explicitly opt into external inference, the server will not send that text to an external model.

## MCP Client Example

Example stdio config:

```json
{
  "mcpServers": {
    "AnchorMem": {
      "command": "node",
      "args": ["--import", "tsx", "src/server.ts"],
      "cwd": "/Users/rikxiao/source/personal_mem_os",
      "env": {
        "MEMORY_DB_PATH": "/Users/rikxiao/source/personal_mem_os/.anchormem/memory.db",
        "REMOTE_INFERENCE_MODE": "off"
      }
    }
  }
}
```

## Data Layout

The database includes:

- `memories`
- `memory_links`
- `memory_events`
- `memory_embeddings`
- `memory_fts`

The data file defaults to [`/.anchormem/memory.db`](/Users/rikxiao/source/personal_mem_os/.anchormem/memory.db) relative to the current working directory when the server starts.

## Scripts

- `npm run dev`
- `npm run build`
- `npm run test`
- `npm run typecheck`

## Current Boundaries

This MVP does not include:

- multi-device sync
- HTTP transport
- UI
- SQLCipher
- cloud storage
- CRDT conflict resolution
- automatic background summarization
