import type {
  MemoryKind,
  MemoryRecord,
  MemoryStatus,
  Sensitivity,
  SourceInfo,
} from "../../types.js";
import type { SqliteDatabase } from "../db.js";

interface CreateMemoryParams {
  id: string;
  kind: MemoryKind;
  status: MemoryStatus;
  title: string | null;
  content: string;
  canonicalKey: string | null;
  importance: number;
  sensitivity: Sensitivity;
  source: SourceInfo;
  metadata: Record<string, unknown>;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

interface FtsRow {
  memory_id: string;
  rank: number;
}

interface MemoryRow {
  id: string;
  kind: MemoryKind;
  status: MemoryStatus;
  title: string | null;
  content: string;
  canonical_key: string | null;
  importance: number;
  sensitivity: Sensitivity;
  source_json: string;
  metadata_json: string;
  tags_json: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  superseded_at: string | null;
}

function rowToMemory(row: MemoryRow): MemoryRecord {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    title: row.title,
    content: row.content,
    canonicalKey: row.canonical_key,
    importance: row.importance,
    sensitivity: row.sensitivity,
    source: JSON.parse(row.source_json),
    metadata: JSON.parse(row.metadata_json),
    tags: JSON.parse(row.tags_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    supersededAt: row.superseded_at,
  };
}

function placeholders(count: number): string {
  return Array.from({ length: count }, () => "?").join(", ");
}

export class MemoriesRepo {
  constructor(private readonly db: SqliteDatabase) {}

  create(params: CreateMemoryParams): void {
    this.db
      .prepare(
        `
          INSERT INTO memories (
            id, kind, status, title, content, canonical_key, importance,
            sensitivity, source_json, metadata_json, tags_json, created_at,
            updated_at
          ) VALUES (
            @id, @kind, @status, @title, @content, @canonicalKey, @importance,
            @sensitivity, @source, @metadata, @tags, @createdAt, @updatedAt
          )
        `,
      )
      .run({
        id: params.id,
        kind: params.kind,
        status: params.status,
        title: params.title,
        content: params.content,
        canonicalKey: params.canonicalKey,
        importance: params.importance,
        sensitivity: params.sensitivity,
        source: JSON.stringify(params.source),
        metadata: JSON.stringify(params.metadata),
        tags: JSON.stringify(params.tags),
        createdAt: params.createdAt,
        updatedAt: params.updatedAt,
      });
  }

  getById(id: string): MemoryRecord | null {
    const row = this.db
      .prepare<[string], MemoryRow>("SELECT * FROM memories WHERE id = ?")
      .get(id);

    return row ? rowToMemory(row) : null;
  }

  listByIds(ids: string[]): MemoryRecord[] {
    if (ids.length === 0) {
      return [];
    }

    const rows = this.db
      .prepare(`SELECT * FROM memories WHERE id IN (${placeholders(ids.length)})`)
      .all(...ids) as MemoryRow[];

    return rows.map(rowToMemory);
  }

  listAll(includeDeleted: boolean, includeHistory: boolean): MemoryRecord[] {
    const clauses = ["1 = 1"];
    if (!includeDeleted) {
      clauses.push("status != 'deleted'");
    }
    if (!includeHistory) {
      clauses.push("status != 'superseded'");
    }

    const rows = this.db
      .prepare<[], MemoryRow>(
        `SELECT * FROM memories WHERE ${clauses.join(" AND ")}`,
      )
      .all();

    return rows.map(rowToMemory);
  }

  listForExport(
    kinds: MemoryKind[] | undefined,
    includeDeleted: boolean,
    since?: string,
  ): MemoryRecord[] {
    const clauses = ["1 = 1"];
    const values: string[] = [];

    if (!includeDeleted) {
      clauses.push("status != 'deleted'");
    }

    if (kinds && kinds.length > 0) {
      clauses.push(`kind IN (${placeholders(kinds.length)})`);
      values.push(...kinds);
    }

    if (since) {
      clauses.push("updated_at >= ?");
      values.push(since);
    }

    const rows = this.db
      .prepare(
        `SELECT * FROM memories WHERE ${clauses.join(" AND ")} ORDER BY created_at ASC`,
      )
      .all(...values) as MemoryRow[];

    return rows.map(rowToMemory);
  }

  findActiveByCanonicalKey(canonicalKey: string): MemoryRecord | null {
    const row = this.db
      .prepare<[string], MemoryRow>(
        "SELECT * FROM memories WHERE canonical_key = ? AND status = 'active'",
      )
      .get(canonicalKey);

    return row ? rowToMemory(row) : null;
  }

  markSuperseded(id: string, updatedAt: string): void {
    this.db
      .prepare(
        `
          UPDATE memories
          SET status = 'superseded',
              superseded_at = ?,
              updated_at = ?
          WHERE id = ?
        `,
      )
      .run(updatedAt, updatedAt, id);
  }

  markDeleted(id: string, deletedAt: string): void {
    this.db
      .prepare(
        `
          UPDATE memories
          SET status = 'deleted',
              deleted_at = ?,
              updated_at = ?
          WHERE id = ?
        `,
      )
      .run(deletedAt, deletedAt, id);
  }

  deleteById(id: string): void {
    this.db.prepare("DELETE FROM memories WHERE id = ?").run(id);
  }

  upsertFts(memoryId: string, title: string | null, content: string): void {
    this.db.prepare("DELETE FROM memory_fts WHERE memory_id = ?").run(memoryId);
    this.db
      .prepare(
        `
          INSERT INTO memory_fts (memory_id, title, content)
          VALUES (?, ?, ?)
        `,
      )
      .run(memoryId, title ?? "", content);
  }

  deleteFts(memoryId: string): void {
    this.db.prepare("DELETE FROM memory_fts WHERE memory_id = ?").run(memoryId);
  }

  searchKeyword(query: string, limit: number): FtsRow[] {
    return this.db
      .prepare<[string, number], FtsRow>(
        `
          SELECT memory_id, bm25(memory_fts) AS rank
          FROM memory_fts
          WHERE memory_fts MATCH ?
          ORDER BY rank
          LIMIT ?
        `,
      )
      .all(query, limit);
  }
}
