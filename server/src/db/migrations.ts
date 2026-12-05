/**
 * Database migrations, run in order. Never edit one that has shipped; add a new one.
 */
export const MIGRATIONS: string[] = [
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

  // Indexes for the lookups the app makes. revisions(page_id, version) is already
  // covered by the UNIQUE constraint above, and every `id` is the primary key.
  `
  -- "Has this change been undone?", asked for every change shown in history and chat.
  CREATE INDEX revisions_by_reverted_revision ON revisions (reverts_revision_id);
  -- The latest chat messages for a page.
  CREATE INDEX chat_messages_by_page ON chat_messages (page_id, id);
  -- Unsupported requests for a page, newest first.
  CREATE INDEX unsupported_requests_by_page ON unsupported_requests (page_id, id);
  `,
];
