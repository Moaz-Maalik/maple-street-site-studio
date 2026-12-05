import type OpenAI from 'openai';
import type { AssistantRequest, CreateResponse } from '../src/ai/tool-loop';
import { openDb } from '../src/db/connection';
import { seedSamplePage } from '../src/db/seed';
import { silentLog } from '../src/lib/logger';
import { createModels } from '../src/models';
import { createServices } from '../src/services';

/** A seeded database with the services on top. `models` is for checking what was saved. */
export function setup({ file = ':memory:', createResponse = null }: { file?: string; createResponse?: CreateResponse | null } = {}) {
  const db = openDb(file);
  const services = createServices({ db, createResponse, log: silentLog });
  seedSamplePage(services.pageService);
  return { ...services, services, models: createModels(db), db };
}

type Item =
  | { kind: 'text'; text: string }
  | { kind: 'call'; name: string; args: unknown }
  | { kind: 'refusal' };

let n = 0;

/** Build a Responses API response, the same shape the OpenAI SDK returns. */
export function reply(items: Item[], status: 'completed' | 'incomplete' = 'completed'): OpenAI.Responses.Response {
  const output = items.map((item) => {
    switch (item.kind) {
      case 'call':
        return { type: 'function_call', id: `fc_${++n}`, call_id: `call_${++n}`, name: item.name, arguments: JSON.stringify(item.args), status: 'completed' };
      case 'text':
        return { type: 'message', id: `msg_${++n}`, role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: item.text, annotations: [] }] };
      case 'refusal':
        return { type: 'message', id: `msg_${++n}`, role: 'assistant', status: 'completed', content: [{ type: 'refusal', refusal: 'No.' }] };
    }
  });
  return {
    id: `resp_${++n}`,
    object: 'response',
    status,
    output,
    incomplete_details: status === 'incomplete' ? { reason: 'max_output_tokens' } : null,
  } as unknown as OpenAI.Responses.Response;
}

/**
 * A scripted model for tests: plays back fixed responses and records every
 * request. Tests must not depend on (or pay for) a live model.
 */
export function scripted(...steps: OpenAI.Responses.Response[]) {
  const requests: AssistantRequest[] = [];
  const createResponse: CreateResponse = async (request) => {
    requests.push(structuredClone(request));
    const next = steps.shift();
    if (!next) throw new Error('script exhausted');
    return next;
  };
  return { createResponse, requests };
}

export const call = (name: string, args: unknown): Item => ({ kind: 'call', name, args });
export const text = (t: string): Item => ({ kind: 'text', text: t });
export const refusal = (): Item => ({ kind: 'refusal' });

/** The model closes Mondays, then confirms. */
export const closeMondays = () => [
  reply([call('update_section', { section_id: 'hours', changes: { days: { monday: { closed: true } } } })]),
  reply([text('Done, Mondays are now closed.')]),
];
