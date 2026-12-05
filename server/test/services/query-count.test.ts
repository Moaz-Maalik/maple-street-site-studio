import { describe, expect, it } from 'vitest';
import { SAMPLE_PAGE_ID as PAGE } from '@site-studio/shared';
import { setup } from '../helpers';

/**
 * Guards against N+1 queries: listing chat messages or history must take the same
 * number of database queries whether the page has 6 changes or 30 (with the same undo / redo depth).
 */
function busyPage(changes: number) {
  const app = setup();
  for (let i = 1; i <= changes; i++) {
    const { revision } = app.pageService.applyOps(PAGE, [{ op: 'update_section', sectionId: 'about', props: { heading: `Heading ${i}` } }], 'assistant');
    app.models.messages.insert(PAGE, { role: 'user', text: `Request ${i}` });
    app.models.messages.insert(PAGE, { role: 'assistant', text: 'Done', revisionId: revision!.id });
    // Undo some changes, and redo some of those, so the "undone by" chains have depth.
    if (i % 3 === 0) {
      const undo = app.revisionService.undo(PAGE, revision!.id);
      if (i % 2 === 0) app.revisionService.undo(PAGE, undo.revision!.id);
    }
  }

  let queries = 0;
  const prepare = app.db.prepare.bind(app.db);
  app.db.prepare = ((sql: string) => {
    queries++;
    return prepare(sql);
  }) as typeof app.db.prepare;
  const count = (run: () => unknown) => {
    queries = 0;
    run();
    return queries;
  };
  return { ...app, count };
}

describe('query counts', () => {
  it('lists chat messages in a fixed number of queries', () => {
    const small = busyPage(6);
    const big = busyPage(30);
    const queries = big.count(() => big.assistantService.listMessages(PAGE));
    expect(queries).toBe(small.count(() => small.assistantService.listMessages(PAGE)));
    // Page check, messages, their changes, then one round per undo level: undo, redo, none left.
    expect(queries).toBe(6);
  });

  it('lists history in a fixed number of queries', () => {
    const small = busyPage(6);
    const big = busyPage(30);
    const queries = big.count(() => big.revisionService.list(PAGE));
    expect(queries).toBe(small.count(() => small.revisionService.list(PAGE)));
    // Page check, the revisions, then one round per undo level: undo, redo, none left.
    expect(queries).toBe(5);
  });
});
