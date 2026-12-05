import type { PageDTO } from '@site-studio/shared';
import type { Db } from '../db/connection';

interface PageRow {
  id: string;
  name: string;
  version: number;
  doc: string;
  updated_at: string;
}

export function createPageModel(db: Db) {
  return {
    findById(id: string): PageDTO | undefined {
      const row = db.prepare('SELECT * FROM pages WHERE id = ?').get(id) as PageRow | undefined;
      return row && toPage(row);
    },

    insert(page: PageDTO): void {
      db.prepare('INSERT INTO pages (id, name, version, doc, updated_at) VALUES (?, ?, ?, ?, ?)').run(
        page.id,
        page.name,
        page.version,
        JSON.stringify(page.doc),
        page.updatedAt,
      );
    },

    update(page: PageDTO): void {
      db.prepare('UPDATE pages SET version = ?, doc = ?, updated_at = ? WHERE id = ?').run(
        page.version,
        JSON.stringify(page.doc),
        page.updatedAt,
        page.id,
      );
    },
  };
}

export type PageModel = ReturnType<typeof createPageModel>;

function toPage(row: PageRow): PageDTO {
  return {
    id: row.id,
    name: row.name,
    version: row.version,
    doc: JSON.parse(row.doc),
    updatedAt: row.updated_at,
  };
}
