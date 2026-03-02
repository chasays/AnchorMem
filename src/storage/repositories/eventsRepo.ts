import type { EventType, MemoryEventRecord } from "../../types.js";
import type { SqliteDatabase } from "../db.js";

interface EventRow {
  id: string;
  memory_id: string | null;
  event_type: EventType;
  payload_json: string;
  created_at: string;
  actor: string;
}

function rowToEvent(row: EventRow): MemoryEventRecord {
  return {
    id: row.id,
    memoryId: row.memory_id,
    eventType: row.event_type,
    payload: JSON.parse(row.payload_json),
    createdAt: row.created_at,
    actor: row.actor,
  };
}

export class EventsRepo {
  constructor(private readonly db: SqliteDatabase) {}

  append(params: {
    id: string;
    memoryId: string | null;
    eventType: EventType;
    payload: Record<string, unknown>;
    createdAt: string;
    actor?: string;
  }): void {
    this.db
      .prepare(
        `
          INSERT INTO memory_events (
            id, memory_id, event_type, payload_json, created_at, actor
          ) VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        params.id,
        params.memoryId,
        params.eventType,
        JSON.stringify(params.payload),
        params.createdAt,
        params.actor ?? "mcp",
      );
  }

  listForMemory(memoryId: string): MemoryEventRecord[] {
    const rows = this.db
      .prepare<[string], EventRow>(
        "SELECT * FROM memory_events WHERE memory_id = ? ORDER BY created_at ASC",
      )
      .all(memoryId);

    return rows.map(rowToEvent);
  }

  listForExport(memoryIds: string[], since?: string): MemoryEventRecord[] {
    if (memoryIds.length === 0) {
      return [];
    }

    const placeholders = Array.from({ length: memoryIds.length }, () => "?").join(
      ", ",
    );
    const sql = since
      ? `
        SELECT * FROM memory_events
        WHERE memory_id IN (${placeholders}) AND created_at >= ?
        ORDER BY created_at ASC
      `
      : `
        SELECT * FROM memory_events
        WHERE memory_id IN (${placeholders})
        ORDER BY created_at ASC
      `;

    const rows = since
      ? (this.db.prepare(sql).all(...memoryIds, since) as EventRow[])
      : (this.db.prepare(sql).all(...memoryIds) as EventRow[]);

    return rows.map(rowToEvent);
  }
}
