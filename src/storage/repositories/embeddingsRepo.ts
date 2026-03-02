import type { MemoryEmbeddingRecord } from "../../types.js";
import type { SqliteDatabase } from "../db.js";

interface EmbeddingRow {
  memory_id: string;
  model_id: string;
  dimensions: number;
  vector_json: string;
  content_hash: string;
  created_at: string;
}

function rowToEmbedding(row: EmbeddingRow): MemoryEmbeddingRecord {
  return {
    memoryId: row.memory_id,
    modelId: row.model_id,
    dimensions: row.dimensions,
    vector: JSON.parse(row.vector_json),
    contentHash: row.content_hash,
    createdAt: row.created_at,
  };
}

export class EmbeddingsRepo {
  constructor(private readonly db: SqliteDatabase) {}

  upsert(params: {
    memoryId: string;
    modelId: string;
    vector: number[];
    contentHash: string;
    createdAt: string;
  }): void {
    this.db
      .prepare(
        `
          INSERT INTO memory_embeddings (
            memory_id, model_id, dimensions, vector_json, content_hash, created_at
          ) VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(memory_id) DO UPDATE SET
            model_id = excluded.model_id,
            dimensions = excluded.dimensions,
            vector_json = excluded.vector_json,
            content_hash = excluded.content_hash,
            created_at = excluded.created_at
        `,
      )
      .run(
        params.memoryId,
        params.modelId,
        params.vector.length,
        JSON.stringify(params.vector),
        params.contentHash,
        params.createdAt,
      );
  }

  listActive(): MemoryEmbeddingRecord[] {
    const rows = this.db
      .prepare<[], EmbeddingRow>(
        `
          SELECT e.*
          FROM memory_embeddings e
          JOIN memories m ON m.id = e.memory_id
          WHERE m.status = 'active'
        `,
      )
      .all();

    return rows.map(rowToEmbedding);
  }

  deleteByMemoryId(memoryId: string): void {
    this.db
      .prepare("DELETE FROM memory_embeddings WHERE memory_id = ?")
      .run(memoryId);
  }
}
