import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { SAMPLE_PAGE_ID } from '@site-studio/shared';
import type { CreateResponse } from '../src/ai/tool-loop';
import { createApp } from '../src/app';
import { call as toolCall, closeMondays, reply, setup, scripted, text } from './helpers';

const servers: { close: () => void }[] = [];
afterEach(() => servers.splice(0).forEach((s) => s.close()));

async function start(createResponse: CreateResponse | null = scripted(...closeMondays()).createResponse) {
  const { services, models } = setup({ createResponse });
  const app = createApp({ services });
  const server = app.listen(0);
  servers.push(server);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/pages/${SAMPLE_PAGE_ID}`;
  const call = async (method: string, path = '', body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as any };
  };
  return { models, call };
}

describe('HTTP API', () => {
  it('saves manual ops and returns the new page and revision', async () => {
    const { call } = await start();
    const res = await call('POST', '/ops', {
      ops: [{ op: 'move_section', sectionId: 'hours', toIndex: 1 }],
    });
    expect(res.status).toBe(200);
    expect(res.body.page.version).toBe(2);
    expect(res.body.revision.changes).toMatchObject([{ sectionId: 'hours', kind: 'moved' }]);
  });

  it('pages through history with ?before=<version>', async () => {
    const { call } = await start();
    for (const toIndex of [1, 2, 3]) await call('POST', '/ops', { ops: [{ op: 'move_section', sectionId: 'hours', toIndex }] });
    const all = await call('GET', '/revisions');
    expect(all.body.items.map((r: { version: number }) => r.version)).toEqual([4, 3, 2, 1]);
    expect(all.body.nextBefore).toBeNull();
    const older = await call('GET', '/revisions?before=3');
    expect(older.body.items.map((r: { version: number }) => r.version)).toEqual([2, 1]);
    expect((await call('GET', '/revisions?before=abc')).status).toBe(400);
  });

  it('pages through chat messages with ?before=<message id>, in chat order', async () => {
    const { models, call } = await start();
    for (let i = 1; i <= 100; i++) models.messages.insert(SAMPLE_PAGE_ID, { role: 'user', text: `Message ${i}` });
    const texts = (body: { items: { text: string }[] }) => body.items.map((m) => m.text);

    const latest = await call('GET', '/messages');
    expect(latest.body.items).toHaveLength(50);
    expect(texts(latest.body).at(0)).toBe('Message 51');
    expect(texts(latest.body).at(-1)).toBe('Message 100');
    expect(latest.body.nextBefore).toBe(latest.body.items[0].id);

    // Exactly 50 earlier messages: they all come back, and there's no next page.
    const earlier = await call('GET', `/messages?before=${latest.body.nextBefore}`);
    expect(earlier.body.items).toHaveLength(50);
    expect(texts(earlier.body).at(0)).toBe('Message 1');
    expect(texts(earlier.body).at(-1)).toBe('Message 50');
    expect(earlier.body.nextBefore).toBeNull();
    expect((await call('GET', '/messages?before=abc')).status).toBe(400);
  });

  it('rejects ops that break the schema with 422 and a readable message', async () => {
    const { call } = await start();
    const res = await call('POST', '/ops', {
      ops: [{ op: 'update_section', sectionId: 'contact', props: { email: 'not-an-email' } }],
    });
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ code: 'validation' });
    expect(res.body.error).toMatch(/email/i);
  });

  it('rejects malformed requests with 400', async () => {
    const { call } = await start();
    expect((await call('POST', '/ops', { ops: [{ op: 'paint_it_red' }] })).status).toBe(400);
  });

  it('runs a chat turn as one revision, then undoes it', async () => {
    const { call } = await start();
    const chat = await call('POST', '/chat', { message: 'We are closed Mondays now' });
    expect(chat.status).toBe(200);
    expect(chat.body.revision).toMatchObject({
      source: 'assistant',
      changes: [{ title: 'Opening hours', details: [{ label: 'Monday › Closed', before: 'No', after: 'Yes' }] }],
    });
    expect(chat.body.newMessages.map((m: any) => m.role)).toEqual(['user', 'assistant']);
    expect(chat.body.newMessages[1].change.id).toBe(chat.body.revision.id);

    const undo = await call('POST', `/revisions/${chat.body.revision.id}/undo`);
    expect(undo.status).toBe(200);
    expect(undo.body.page.doc.sections.find((s: any) => s.id === 'hours').props.days.monday.closed).toBe(false);

    const messages = await call('GET', '/messages');
    expect(messages.body.items[1].change.revertedByRevisionId).toBe(undo.body.revision.id);
  });

  it('saves several edits from one message as one change, and one Undo reverts them all', async () => {
    const { call } = await start(
      scripted(
        // Three edits in one response, then one more in the next round.
        reply([
          toolCall('update_section', { section_id: 'hours', changes: { days: { monday: { closed: true } } } }),
          toolCall('update_section', { section_id: 'about', changes: { heading: 'Our story' } }),
          toolCall('add_section', { section_type: 'banner', props: { message: 'Closed December 25', style: 'highlight' }, position: 0 }),
        ]),
        reply([toolCall('remove_section', { section_id: 'photos' })]),
        reply([text('Done: Mondays closed, new heading, a banner, and the photos are gone.')]),
      ).createResponse,
    );
    const before = (await call('GET', '')).body.doc;
    const chat = await call('POST', '/chat', { message: 'Closed Mondays, rename About, add a Dec 25 banner, drop the photos' });
    expect(chat.body.page.version).toBe(2); // one change for the whole message
    expect(chat.body.revision.changes.map((c: any) => [c.kind, c.sectionId]).sort()).toEqual(
      [['added', expect.any(String)], ['removed', 'photos'], ['updated', 'about'], ['updated', 'hours']].sort(),
    );

    const undo = await call('POST', `/revisions/${chat.body.revision.id}/undo`);
    expect(undo.body.page.doc).toEqual(before);
  });

  it('keeps the valid edits from a message when one of its tool calls is rejected', async () => {
    const { call } = await start(
      scripted(
        reply([
          toolCall('update_section', { section_id: 'about', changes: { heading: 'Our story' } }),
          toolCall('update_section', { section_id: 'contact', changes: { email: 'not-an-email' } }),
        ]),
        reply([text('I renamed About, but that email address doesn’t look right. Could you check it?')]),
      ).createResponse,
    );
    const chat = await call('POST', '/chat', { message: 'Rename About to Our story and set the email to not-an-email' });
    expect(chat.body.revision.changes.map((c: any) => c.sectionId)).toEqual(['about']);
    expect(chat.body.page.doc.sections.find((s: any) => s.id === 'contact').props.email).not.toBe('not-an-email');
  });

  it('returns 409 when an undo would lose later edits', async () => {
    const { call } = await start();
    const first = await call('POST', '/ops', { ops: [{ op: 'update_section', sectionId: 'about', props: { heading: 'A' } }] });
    await call('POST', '/ops', { ops: [{ op: 'update_section', sectionId: 'about', props: { heading: 'B' } }] });
    const res = await call('POST', `/revisions/${first.body.revision.id}/undo`);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('conflict');
  });

  it('replays an assistant turn onto edits made while it was thinking', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const script = scripted(...closeMondays()).createResponse;
    const slow: CreateResponse = async (req) => {
      await gate;
      return script(req);
    };
    const { call } = await start(slow);
    const chat = call('POST', '/chat', { message: 'We are closed Mondays now' });
    await new Promise((r) => setTimeout(r, 30));
    await call('POST', '/ops', { ops: [{ op: 'update_section', sectionId: 'about', props: { heading: 'Edited meanwhile' } }] });
    release();
    const res = await chat;
    const doc = res.body.page.doc;
    expect(doc.sections.find((s: any) => s.id === 'about').props.heading).toBe('Edited meanwhile');
    expect(doc.sections.find((s: any) => s.id === 'hours').props.days.monday.closed).toBe(true);
    expect(res.body.page.version).toBe(3);
  });

  it('only runs one assistant turn per page at a time', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const script = scripted(...closeMondays()).createResponse;
    const slow: CreateResponse = async (req) => {
      await gate;
      return script(req);
    };
    const { call } = await start(slow);
    const first = call('POST', '/chat', { message: 'We are closed Mondays now' });
    await new Promise((r) => setTimeout(r, 30));
    const second = await call('POST', '/chat', { message: 'And Tuesdays' });
    expect(second.status).toBe(429);
    release();
    expect((await first).status).toBe(200);
  });

  it('reports the assistant as unavailable without a key, but manual editing works', async () => {
    const { call } = await start(null);
    expect((await call('POST', '/chat', { message: 'hi' })).status).toBe(503);
    expect((await call('POST', '/ops', { ops: [{ op: 'remove_section', sectionId: 'photos' }] })).status).toBe(200);
  });

  it('turns model failures into a friendly 502, keeping her message and changing nothing', async () => {
    const { call } = await start(async () => {
      throw new Error('network down');
    });
    const res = await call('POST', '/chat', { message: 'We are closed Mondays now' });
    expect(res.status).toBe(502);
    expect(res.body.code).toBe('assistant_failed');
    const messages = (await call('GET', '/messages')).body.items;
    expect(messages.map((m: any) => [m.role, m.change])).toEqual([['user', null], ['assistant', null]]);
    expect(messages[0].text).toBe('We are closed Mondays now');
    expect(messages[1].text).toMatch(/something went wrong/);
    expect((await call('GET', '')).body.version).toBe(1);
  });

  it('saves her message before the assistant answers, and sends it to the model once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const { createResponse, requests } = scripted(...closeMondays());
    const { call } = await start(async (req) => {
      await gate;
      return createResponse(req);
    });
    const chat = call('POST', '/chat', { message: 'We are closed Mondays now' });
    await new Promise((r) => setTimeout(r, 30));
    // While the model is still thinking, her message is already saved.
    expect((await call('GET', '/messages')).body.items.map((m: any) => m.text)).toEqual(['We are closed Mondays now']);
    release();
    expect((await chat).body.newMessages.map((m: any) => m.role)).toEqual(['user', 'assistant']);
    expect(JSON.stringify(requests[0]!.input).split('We are closed Mondays now').length - 1).toBe(1);
  });

  it('returns the first result for a retried request instead of applying it twice', async () => {
    const { createResponse, requests } = scripted(...closeMondays());
    const { call } = await start(createResponse);
    const key = { 'idempotency-key': 'b1d2c3' };
    const first = await call('POST', '/chat', { message: 'We are closed Mondays now' }, key);
    const retry = await call('POST', '/chat', { message: 'We are closed Mondays now' }, key);
    expect(retry.status).toBe(200);
    expect(retry.body.newMessages).toEqual(first.body.newMessages);
    expect(retry.body.revision).toEqual(first.body.revision);
    expect(retry.body.page.version).toBe(2); // applied once
    expect(requests).toHaveLength(2); // the model's two rounds for the first request only
    expect((await call('GET', '/messages')).body.items).toHaveLength(2);
  });

  it('rejects a reused request key with a different message', async () => {
    const { call } = await start();
    const key = { 'idempotency-key': 'b1d2c3' };
    await call('POST', '/chat', { message: 'We are closed Mondays now' }, key);
    const res = await call('POST', '/chat', { message: 'And Tuesdays' }, key);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('conflict');
  });

  it('runs a retried request again when the first attempt failed', async () => {
    const script = scripted(...closeMondays()).createResponse;
    let failed = false;
    const { call } = await start(async (req) => {
      if (!failed) {
        failed = true;
        throw new Error('network down');
      }
      return script(req);
    });
    const key = { 'idempotency-key': 'b1d2c3' };
    expect((await call('POST', '/chat', { message: 'We are closed Mondays now' }, key)).status).toBe(502);
    const retry = await call('POST', '/chat', { message: 'We are closed Mondays now' }, key);
    expect(retry.status).toBe(200);
    expect(retry.body.page.version).toBe(2);
  });

  it('records unsupported requests for the product team', async () => {
    const { models, call } = await start(
      scripted(
        reply([toolCall('note_unsupported_request', { request: 'Change the font colour to purple' })]),
        reply([text('That needs a developer, so I’ve passed it on.')]),
      ).createResponse,
    );
    await call('POST', '/chat', { message: 'Can you change the font colour to purple?' });
    expect(models.unsupportedRequests.listByPage(SAMPLE_PAGE_ID)).toMatchObject([{ request: 'Change the font colour to purple' }]);
  });
});
