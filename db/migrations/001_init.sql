CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  status TEXT NOT NULL,
  title TEXT,
  content TEXT NOT NULL,
  canonical_key TEXT,
  importance INTEGER NOT NULL DEFAULT 3,
  sensitivity TEXT NOT NULL DEFAULT 'low',
  source_json TEXT NOT NULL DEFAULT '{}',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  tags_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  superseded_at TEXT,
  CHECK (kind IN ('episode', 'fact', 'preference', 'procedure')),
  CHECK (status IN ('active', 'superseded', 'deleted')),
  CHECK (sensitivity IN ('low', 'medium', 'high')),
  CHECK (json_valid(source_json)),
  CHECK (json_valid(metadata_json)),
  CHECK (json_valid(tags_json))
);

CREATE UNIQUE INDEX IF NOT EXISTS memories_active_canonical_key_idx
ON memories(canonical_key)
WHERE canonical_key IS NOT NULL AND status = 'active';

CREATE TABLE IF NOT EXISTS memory_links (
  id TEXT PRIMARY KEY,
  from_memory_id TEXT NOT NULL,
  to_memory_id TEXT NOT NULL,
  relation TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS memory_links_from_idx
ON memory_links(from_memory_id);

CREATE INDEX IF NOT EXISTS memory_links_to_idx
ON memory_links(to_memory_id);

CREATE TABLE IF NOT EXISTS memory_events (
  id TEXT PRIMARY KEY,
  memory_id TEXT,
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'mcp',
  CHECK (json_valid(payload_json))
);

CREATE INDEX IF NOT EXISTS memory_events_memory_idx
ON memory_events(memory_id, created_at);

CREATE TABLE IF NOT EXISTS memory_embeddings (
  memory_id TEXT PRIMARY KEY,
  model_id TEXT NOT NULL,
  dimensions INTEGER NOT NULL,
  vector_json TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  CHECK (json_valid(vector_json))
);

CREATE VIRTUAL TABLE IF NOT EXISTS memory_fts USING fts5(
  memory_id UNINDEXED,
  title,
  content
);
