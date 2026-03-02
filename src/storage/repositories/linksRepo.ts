import type { MemoryLinkRecord } from "../../types.js";
import type { SqliteDatabase } from "../db.js";

interface LinkRow {
  id: string;
  from_memory_id: string;
  to_memory_id: string;
  relation: string;
  created_at: string;
}

function rowToLink(row: LinkRow): MemoryLinkRecord {
  return {
    id: row.id,
    fromMemoryId: row.from_memory_id,
    toMemoryId: row.to_memory_id,
    relation: row.relation,
    createdAt: row.created_at,
  };
}

export class LinksRepo {
  constructor(private readonly db: SqliteDatabase) {}

  create(params: {
    id: string;
    fromMemoryId: string;
    toMemoryId: string;
    relation: string;
    createdAt: string;
  }): void {
    this.db
      .prepare(
        `
          INSERT INTO memory_links (
            id, from_memory_id, to_memory_id, relation, created_at
          ) VALUES (?, ?, ?, ?, ?)
        `,
      )
      .run(
        params.id,
        params.fromMemoryId,
        params.toMemoryId,
        params.relation,
        params.createdAt,
      );
  }

  listForMemory(memoryId: string): MemoryLinkRecord[] {
    const rows = this.db
      .prepare<[string, string], LinkRow>(
        `
          SELECT * FROM memory_links
          WHERE from_memory_id = ? OR to_memory_id = ?
          ORDER BY created_at ASC
        `,
      )
      .all(memoryId, memoryId);

    return rows.map(rowToLink);
  }

  listForExport(memoryIds: string[]): MemoryLinkRecord[] {
    if (memoryIds.length === 0) {
      return [];
    }

    const placeholders = Array.from({ length: memoryIds.length }, () => "?").join(
      ", ",
    );
    const rows = this.db
      .prepare(
        `
          SELECT * FROM memory_links
          WHERE from_memory_id IN (${placeholders})
             OR to_memory_id IN (${placeholders})
          ORDER BY created_at ASC
        `,
      )
      .all(...memoryIds, ...memoryIds) as LinkRow[];

    return rows.map(rowToLink);
  }

  deleteForMemory(memoryId: string): void {
    this.db
      .prepare(
        "DELETE FROM memory_links WHERE from_memory_id = ? OR to_memory_id = ?",
      )
      .run(memoryId, memoryId);
  }
}
