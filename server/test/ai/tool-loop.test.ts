import { describe, expect, it } from 'vitest';
import { samplePage } from '@site-studio/shared';
import { MAX_ROUNDS, runAssistant } from '../../src/ai/tool-loop';
import { call, closeMondays, refusal, reply, scripted, text } from '../helpers';

const input = (message: string) => ({ businessName: 'Maple Street Bakery', doc: samplePage(), history: [], message });
const outputsOf = (request: { input: unknown[] }) =>
  request.input.filter((i) => (i as { type?: string }).type === 'function_call_output') as { output: string }[];

describe('runAssistant', () => {
  it('applies a valid tool call and returns the reply', async () => {
    const { createResponse, requests } = scripted(...closeMondays());
    const result = await runAssistant(createResponse, input('we are closed mondays now'));
    expect(result.reply).toBe('Done, Mondays are now closed.');
    expect(result.ops).toHaveLength(1);
    expect(result.doc.sections.find((s) => s.id === 'hours')!.props).toMatchObject({ days: { monday: { closed: true } } });

    // The model saw the catalog, the tools and the page.
    expect(requests[0]!.instructions).toContain('### hours: Opening hours');
    expect(requests[0]!.tools.map((t) => t.name)).toEqual([
      'update_section',
      'add_section',
      'remove_section',
      'move_section',
      'note_unsupported_request',
    ]);
    expect(JSON.stringify(requests[0]!.input)).toContain('<current_page>');
    // Round 2 carries the model's own call back, plus our result.
    expect(outputsOf(requests[1]!)[0]!.output).toMatch(/^OK\. Section "Opening hours"/);
  });

  it('feeds schema errors back so the model can correct itself', async () => {
    const { createResponse, requests } = scripted(
      reply([call('update_section', { section_id: 'hours', changes: { days: { monday: { open: '7am' } } } })]),
      reply([call('update_section', { section_id: 'hours', changes: { days: { monday: { open: '07:30' } } } })]),
      reply([text('Fixed.')]),
    );
    const result = await runAssistant(createResponse, input('open at 7:30 on mondays'));
    expect(outputsOf(requests[1]!)[0]!.output).toMatch(/^ERROR: .*Use a 24-hour time/s);
    expect(result.ops).toHaveLength(1);
    expect(result.doc.sections.find((s) => s.id === 'hours')!.props).toMatchObject({ days: { monday: { open: '07:30' } } });
  });

  it('rejects things outside the schema and records unsupported requests', async () => {
    const { createResponse } = scripted(
      reply([
        call('update_section', { section_id: 'about', changes: { fontColor: 'purple' } }),
        call('add_section', { section_type: 'booking_form', props: {} }),
        call('note_unsupported_request', { request: 'Purple font' }),
      ]),
      reply([text('Changing fonts needs a developer, so I’ve passed that on.')]),
    );
    const result = await runAssistant(createResponse, input('make the font purple'));
    expect(result.ops).toEqual([]);
    expect(result.doc).toEqual(samplePage());
    expect(result.unsupported).toEqual(['Purple font']);
  });

  it('handles tool arguments that are not valid JSON', async () => {
    const broken = reply([call('update_section', {})]);
    (broken.output[0] as { arguments: string }).arguments = '{"section_id": "hours",';
    const { createResponse, requests } = scripted(broken, reply([text('Sorry.')]));
    const result = await runAssistant(createResponse, input('hi'));
    expect(outputsOf(requests[1]!)[0]!.output).toMatch(/not valid JSON/);
    expect(result.ops).toEqual([]);
  });

  it('gives up after the round limit and leaves the page untouched', async () => {
    const steps = Array.from({ length: MAX_ROUNDS }, () =>
      reply([call('update_section', { section_id: 'about', changes: { heading: 'Loop' } })]),
    );
    const { createResponse } = scripted(...steps);
    const result = await runAssistant(createResponse, input('loop forever'));
    expect(result.ops).toEqual([]);
    expect(result.doc).toEqual(samplePage());
    expect(result.reply).toMatch(/left the page as it was/);
  });

  it('does not apply anything on a refusal', async () => {
    const { createResponse } = scripted(reply([refusal()]));
    const result = await runAssistant(createResponse, input('something bad'));
    expect(result.ops).toEqual([]);
    expect(result.reply).toMatch(/can't help/);
  });

  it('never runs tool calls from a response that was cut off', async () => {
    const { createResponse } = scripted(
      reply([call('update_section', { section_id: 'about', changes: { heading: 'Half' } })], 'incomplete'),
    );
    const result = await runAssistant(createResponse, input('rewrite everything'));
    expect(result.ops).toEqual([]);
    expect(result.doc).toEqual(samplePage());
  });

  it('sends prior chat turns as history, starting with a user turn', async () => {
    const { createResponse, requests } = scripted(reply([text('Sure.')]));
    await runAssistant(createResponse, {
      ...input('and tuesdays too'),
      history: [
        { role: 'assistant', text: 'orphan' },
        { role: 'user', text: 'closed mondays' },
        { role: 'assistant', text: 'Done.' },
      ],
    });
    const roles = requests[0]!.input.map((m) => (m as { role: string }).role);
    expect(roles).toEqual(['user', 'assistant', 'user']);
  });
});
