/**
 * Database migrations, run in order. Never edit one that has shipped; add a new one.
 *
 * No secondary indexes yet: with one page they make no difference. With real data,
 * add indexes on revisions(reverts_revision_id) and chat_messages(page_id, id).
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
];
