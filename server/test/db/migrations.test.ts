import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { openDb } from '../../src/db/connection';
import { MIGRATIONS } from '../../src/db/migrations';

const indexNames = (db: DatabaseSync) =>
  (db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[])
    .map((row) => row.name)
    .sort();

describe('database migrations', () => {
  it('upgrades an existing database and keeps the data', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'site-studio-')), 'old.db');
    const old = new DatabaseSync(file);
    old.exec(MIGRATIONS[0]!);
    old.exec('PRAGMA user_version = 1');
    old.exec(`INSERT INTO pages (id, name, version, doc, updated_at) VALUES ('p', 'Bakery', 1, '{}', 'now')`);
    old.close();

    const db = openDb(file);
    expect((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(MIGRATIONS.length);
    expect(indexNames(db)).toEqual([
      'chat_messages_by_page',
      'chat_messages_by_request',
      'revisions_by_reverted_revision',
      'unsupported_requests_by_page',
    ]);
    expect(db.prepare('SELECT name FROM pages').all()).toEqual([{ name: 'Bakery' }]);
  });

  // The lookups the models make. None of them should read a whole table.
  it.each([
    'SELECT * FROM pages WHERE id = ?',
    'SELECT * FROM revisions WHERE page_id = ? AND id = ?',
    'SELECT * FROM revisions WHERE page_id = ? AND version < ? ORDER BY version DESC LIMIT ?',
    'SELECT doc FROM revisions WHERE page_id = ? AND version = ?',
    'SELECT id FROM revisions WHERE reverts_revision_id = ? ORDER BY id DESC LIMIT 1',
    'SELECT * FROM chat_messages WHERE page_id = ? ORDER BY id DESC LIMIT ?',
    'SELECT * FROM chat_messages WHERE page_id = ? AND id = ?',
    'SELECT * FROM chat_messages WHERE page_id = ? AND request_id = ?',
    'SELECT * FROM unsupported_requests WHERE page_id = ? ORDER BY id DESC',
  ])('uses an index for: %s', (query) => {
    const db = openDb(':memory:');
    const params = Array<number>(query.split('?').length - 1).fill(1);
    const plan = (db.prepare(`EXPLAIN QUERY PLAN ${query}`).all(...params) as { detail: string }[]).map((row) => row.detail);
    expect(plan.join('\n')).toMatch(/^SEARCH \w+ USING/);
    expect(plan.join('\n')).not.toMatch(/SCAN|TEMP B-TREE/);
  });
});
