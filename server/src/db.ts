import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Ordered migrations; PRAGMA user_version tracks how many have run.
 *
 * No secondary indexes yet: at one page they make no difference. With real data
 * volume, add indexes on revisions(reverts_revision_id) and chat_messages(page_id, id).
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE pages (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    version     INTEGER NOT NULL,
    doc         TEXT NOT NULL,
    updated_at  TEXT NOT NULL
  );
  CREATE TABLE revisions (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    page_id              TEXT NOT NULL REFERENCES pages(id),
    version              INTEGER NOT NULL,
    source               TEXT NOT NULL,
    summary              TEXT NOT NULL,
    doc                  TEXT NOT NULL,
    ops                  TEXT NOT NULL,
    changes              TEXT NOT NULL,
    reverts_revision_id  INTEGER REFERENCES revisions(id),
    created_at           TEXT NOT NULL,
    UNIQUE (page_id, version)
  );
  CREATE TABLE chat_messages (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    page_id      TEXT NOT NULL REFERENCES pages(id),
    role         TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    text         TEXT NOT NULL,
    revision_id  INTEGER REFERENCES revisions(id),
    created_at   TEXT NOT NULL
  );
  CREATE TABLE unsupported_requests (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    page_id     TEXT NOT NULL REFERENCES pages(id),
    request     TEXT NOT NULL,
    created_at  TEXT NOT NULL
  );
  `,
];

export type Db = DatabaseSync;

export function openDb(file: string): Db {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  migrate(db);
  return db;
}

function migrate(db: Db) {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number };
  for (let v = row.user_version; v < MIGRATIONS.length; v++) {
    transaction(db, () => {
      db.exec(MIGRATIONS[v]!);
      db.exec(`PRAGMA user_version = ${v + 1}`);
    });
  }
}

export function transaction<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
