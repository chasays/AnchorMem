import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { SqliteDatabase } from "./db.js";

function migrationsDirectory(): string {
  return path.resolve(process.cwd(), "db", "migrations");
}

export function runMigrations(db: SqliteDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `);

  const applied = new Set(
    db
      .prepare<[], { version: string }>(
        "SELECT version FROM schema_migrations",
      )
      .all()
      .map((row) => row.version),
  );

  const files = readdirSync(migrationsDirectory())
    .filter((file) => file.endsWith(".sql"))
    .sort();

  const recordMigration = db.prepare(
    "INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)",
  );

  for (const file of files) {
    if (applied.has(file)) {
      continue;
    }

    const sql = readFileSync(path.join(migrationsDirectory(), file), "utf8");
    const appliedAt = new Date().toISOString();

    const transaction = db.transaction(() => {
      db.exec(sql);
      recordMigration.run(file, appliedAt);
    });

    transaction();
  }
}
