import { describe, expect, it } from 'vitest';
import { SAMPLE_PAGE_ID as PAGE } from '@site-studio/shared';
import { closeMondays, scripted, setup } from '../helpers';

describe('assistantService', () => {
  it('saves a turn’s edits and its reply together, or neither', async () => {
    const { assistantService, pageService, db } = setup({ createResponse: scripted(...closeMondays()).createResponse });
    // Make saving the reply fail, as a full disk would.
    db.exec(`CREATE TRIGGER no_replies BEFORE INSERT ON chat_messages WHEN NEW.role = 'assistant' AND NEW.reply_to_id IS NOT NULL
             BEGIN SELECT RAISE(ABORT, 'disk full'); END`);

    await expect(assistantService.chat(PAGE, 'We are closed Mondays now')).rejects.toThrow('disk full');
    expect(pageService.get(PAGE).version).toBe(1);
    expect(assistantService.listMessages(PAGE).items.map((m) => m.role)).toEqual(['user']);
  });
});
