import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { MIGRATIONS } from './migrations';

export type Db = DatabaseSync;

/** Opens (or creates) the database file and brings its tables up to date. */
export function openDb(file: string): Db {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  migrate(db);
  return db;
}

/**
 * Runs `fn` in one transaction: everything is saved, or nothing is.
 * Inside another transaction it runs as a savepoint: if `fn` throws, only its own
 * writes are undone, and the outer transaction decides what happens to the rest.
 */
export function transaction<T>(db: Db, fn: () => T): T {
  if (db.isTransaction) return savepoint(db, fn);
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

function savepoint<T>(db: Db, fn: () => T): T {
  db.exec('SAVEPOINT nested');
  try {
    const result = fn();
    db.exec('RELEASE nested');
    return result;
  } catch (error) {
    db.exec('ROLLBACK TO nested; RELEASE nested');
    throw error;
  }
}

/** PRAGMA user_version stores how many migrations have run. */
function migrate(db: Db) {
  const { user_version: done } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  for (let version = done; version < MIGRATIONS.length; version++) {
    transaction(db, () => {
      db.exec(MIGRATIONS[version]!);
      db.exec(`PRAGMA user_version = ${version + 1}`);
    });
  }
}
