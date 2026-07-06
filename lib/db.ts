import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

const DB_PATH = process.env.DB_PATH || "./data/life.db";

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const globalForDb = globalThis as unknown as { db?: Database.Database };

export const db = globalForDb.db ?? new Database(DB_PATH);
globalForDb.db = db;

db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS daily_entries (
  date TEXT PRIMARY KEY,
  task1 TEXT NOT NULL,
  task2 TEXT,
  task3 TEXT,
  health_action TEXT,
  build_action TEXT,
  avoiding TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS habits (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'boolean',
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS habit_logs (
  date TEXT NOT NULL,
  habit_id INTEGER NOT NULL REFERENCES habits(id),
  value INTEGER NOT NULL,
  PRIMARY KEY (date, habit_id)
);

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  next_action TEXT,
  deadline TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS daily_plans (
  date TEXT PRIMARY KEY,
  plan_json TEXT NOT NULL,
  model TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS closeouts (
  date TEXT PRIMARY KEY,
  task1_done INTEGER NOT NULL DEFAULT 0,
  task2_done INTEGER NOT NULL DEFAULT 0,
  task3_done INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_context (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  content TEXT NOT NULL DEFAULT ''
);

INSERT OR IGNORE INTO habits (name, kind, sort_order) VALUES
  ('Workout', 'boolean', 1),
  ('Deep work', 'boolean', 2),
  ('Content posted', 'boolean', 3),
  ('Wim Hof breathing', 'boolean', 4),
  ('Sleep quality', 'scale', 5),
  ('No wasted scrolling', 'boolean', 6);

INSERT OR IGNORE INTO user_context (id, content) VALUES (1, '');
`);
