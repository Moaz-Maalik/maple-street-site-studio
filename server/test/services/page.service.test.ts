import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SAMPLE_PAGE_ID as PAGE, ValidationError, type Op } from '@site-studio/shared';
import { setup } from '../helpers';

const editHeading = (heading: string): Op[] => [{ op: 'update_section', sectionId: 'about', props: { heading } }];

describe('pageService', () => {
  it('seeds the sample page as version 1', () => {
    const { pageService, revisionService } = setup();
    expect(pageService.get(PAGE).version).toBe(1);
    expect(revisionService.list(PAGE).items).toMatchObject([{ version: 1, source: 'seed' }]);
  });

  it('records each change as a revision with a description', () => {
    const { pageService } = setup();
    const { page, revision } = pageService.applyOps(PAGE, editHeading('Our story'));
    expect(page.version).toBe(2);
    expect(revision).toMatchObject({
      source: 'manual',
      summary: 'Edited Text: Our story',
      changes: [{ sectionId: 'about', kind: 'updated', details: [{ label: 'Heading', before: 'About us', after: 'Our story' }] }],
    });
  });

  it('skips no-op changes', () => {
    const { pageService } = setup();
    const { revision } = pageService.applyOps(PAGE, editHeading('About us'));
    expect(revision).toBeNull();
    expect(pageService.get(PAGE).version).toBe(1);
  });

  it('rolls back and stores nothing when a change is invalid', () => {
    const { pageService } = setup();
    expect(() => pageService.applyOps(PAGE, [{ op: 'add_section', sectionType: 'hero' }])).toThrow(ValidationError);
    expect(pageService.get(PAGE).version).toBe(1);
  });

  it('keeps everything across a restart (same database file)', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'site-studio-')), 'test.db');
    const first = setup({ file });
    first.pageService.applyOps(PAGE, editHeading('Saved for tomorrow'));
    first.models.messages.insert(PAGE, { role: 'user', text: 'hello' });

    const second = setup({ file });
    expect(second.pageService.get(PAGE).version).toBe(2);
    expect(second.pageService.get(PAGE).doc.sections.find((s) => s.id === 'about')!.props).toMatchObject({
      heading: 'Saved for tomorrow',
    });
    expect(second.models.messages.listRecent(PAGE, { limit: 10 }).map((m) => m.text)).toEqual(['hello']);
  });
});
