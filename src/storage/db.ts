import BetterSqlite3 from "better-sqlite3";
import type { AppConfig } from "../config.js";
import { ensureDatabaseDirectory } from "../config.js";
import { runMigrations } from "./migrations.js";

export type SqliteDatabase = BetterSqlite3.Database;

export function openDatabase(config: AppConfig): SqliteDatabase {
  ensureDatabaseDirectory(config.dbPath);

  const db = new BetterSqlite3(config.dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = OFF");
  db.pragma("synchronous = NORMAL");

  runMigrations(db);

  return db;
}
