import { describe, expect, it } from 'vitest';
import { openDb, transaction } from '../../src/db/connection';

describe('transaction', () => {
  const setup = () => {
    const db = openDb(':memory:');
    db.exec(`INSERT INTO pages (id, name, version, doc, updated_at) VALUES ('p', 'Bakery', 1, '{}', 'now')`);
    const rename = (name: string) => db.prepare(`UPDATE pages SET name = ? WHERE id = 'p'`).run(name);
    const name = () => (db.prepare(`SELECT name FROM pages WHERE id = 'p'`).get() as { name: string }).name;
    return { db, rename, name };
  };

  it('saves nothing when it throws', () => {
    const { db, rename, name } = setup();
    expect(() =>
      transaction(db, () => {
        rename('Changed');
        throw new Error('boom');
      }),
    ).toThrow('boom');
    expect(name()).toBe('Bakery');
  });

  it('nested: a failing inner one undoes only its own writes', () => {
    const { db, rename, name } = setup();
    transaction(db, () => {
      rename('Outer');
      expect(() =>
        transaction(db, () => {
          rename('Inner');
          throw new Error('boom');
        }),
      ).toThrow('boom');
    });
    expect(name()).toBe('Outer');
    expect(db.isTransaction).toBe(false);
  });

  it('nested: a failing outer one undoes the inner writes too', () => {
    const { db, rename, name } = setup();
    expect(() =>
      transaction(db, () => {
        transaction(db, () => rename('Inner'));
        throw new Error('boom');
      }),
    ).toThrow('boom');
    expect(name()).toBe('Bakery');
  });
});
