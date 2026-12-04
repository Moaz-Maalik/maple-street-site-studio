/**
 * The assistant loop: a plain tool-calling loop that we own, because
 *  - every tool call must be validated and applied to a working copy of the page,
 *  - the whole turn must become ONE revision (one undo), committed by the caller,
 *  - the model call sits behind `CreateResponse` so tests can script it.
 */
import type OpenAI from 'openai';
import {
  ValidationError,
  applyOp,
  sectionTitle,
  type AppliedOp,
  type PageDoc,
} from '@site-studio/shared';
import { buildSystemPrompt, pageContext } from './prompt';
import { TOOLS, parseToolCall } from './tools';

type Response = OpenAI.Responses.Response;
type InputItem = OpenAI.Responses.ResponseInputItem;

export interface AssistantRequest {
  instructions: string;
  input: InputItem[];
  tools: OpenAI.Responses.FunctionTool[];
}

/** One model call. Implemented by the OpenAI client, or by scripted models in tests. */
export type CreateResponse = (request: AssistantRequest) => Promise<Response>;

export interface HistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AssistantInput {
  businessName: string;
  doc: PageDoc;
  history: HistoryTurn[];
  message: string;
}

export interface AssistantResult {
  reply: string;
  /** Ops as applied, in order. Empty if nothing changed or the turn was abandoned. */
  ops: AppliedOp[];
  doc: PageDoc;
  unsupported: string[];
}

export const MAX_ROUNDS = 8;

export async function runAssistant(createResponse: CreateResponse, input: AssistantInput): Promise<AssistantResult> {
  let working = input.doc;
  const ops: AppliedOp[] = [];
  const unsupported: string[] = [];

  const instructions = buildSystemPrompt(input.businessName);
  const conversation: InputItem[] = [
    ...historyToInput(input.history),
    {
      role: 'user',
      content: [
        { type: 'input_text', text: pageContext(input.doc) },
        { type: 'input_text', text: input.message },
      ],
    },
  ];

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const response = await createResponse({ instructions, input: conversation, tools: TOOLS });

    if (isRefusal(response)) {
      return abandon(input.doc, "Sorry, I can't help with that one.", unsupported);
    }
    if (response.status === 'incomplete') {
      // Cut off mid-way (output limit): a half-written tool call may still parse, so never run it.
      return abandon(input.doc, 'Sorry, that was too big a change for me to make in one go. Could you break it into smaller steps?', unsupported);
    }

    const calls = response.output.filter(
      (item): item is OpenAI.Responses.ResponseFunctionToolCall => item.type === 'function_call',
    );
    if (calls.length === 0) {
      return { reply: replyText(response, ops), ops, doc: working, unsupported };
    }

    // Pass the model's own output (including encrypted reasoning) back, then our results.
    conversation.push(...(response.output as InputItem[]));
    for (const call of calls) {
      conversation.push({ type: 'function_call_output', call_id: call.call_id, output: runCall(call) });
    }
  }

  return abandon(input.doc, 'Sorry, I got stuck making that change, so I left the page as it was. Could you try asking in a different way?', unsupported);

  function runCall(call: OpenAI.Responses.ResponseFunctionToolCall): string {
    let args: unknown;
    try {
      args = JSON.parse(call.arguments || '{}');
    } catch {
      return 'ERROR: arguments were not valid JSON. Send them again as a JSON object.';
    }
    const parsed = parseToolCall(call.name, args);
    if (parsed.kind === 'error') return `ERROR: ${parsed.message}`;
    if (parsed.kind === 'unsupported') {
      unsupported.push(parsed.request);
      return 'Recorded for the product team.';
    }
    try {
      const applied = applyOp(working, parsed.op);
      working = applied.doc;
      ops.push(applied.op);
      return describeResult(working, applied.op);
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      return `ERROR: rejected, nothing changed. ${error.message}`;
    }
  }
}

function abandon(doc: PageDoc, reply: string, unsupported: string[]): AssistantResult {
  return { reply, ops: [], doc, unsupported };
}

function isRefusal(response: Response): boolean {
  if (response.incomplete_details?.reason === 'content_filter') return true;
  return response.output.some(
    (item) => item.type === 'message' && item.content.some((c) => c.type === 'refusal'),
  );
}

/** The model's final words, read from the output items (not the SDK's convenience getter, so scripted responses work too). */
function replyText(response: Response, ops: AppliedOp[]): string {
  const text = response.output
    .flatMap((item) => (item.type === 'message' ? item.content : []))
    .map((c) => (c.type === 'output_text' ? c.text : ''))
    .join('\n')
    .trim();
  if (text) return text;
  return ops.length ? 'Done! Have a look at the page.' : "Sorry, I didn't quite catch that. Could you say it another way?";
}

/** Short confirmation fed back to the model so it can check its own work. */
function describeResult(doc: PageDoc, op: AppliedOp): string {
  const positions = doc.sections.map((s, i) => `${i}: ${s.id} (${s.type})`).join(', ');
  switch (op.op) {
    case 'update_section':
    case 'add_section': {
      const section = doc.sections.find((s) => s.id === op.sectionId)!;
      return `OK. Section "${sectionTitle(section)}" is now: ${JSON.stringify(section)}`;
    }
    case 'remove_section':
      return `OK, removed. Page order is now: ${positions}`;
    case 'move_section':
      return `OK, moved. Page order is now: ${positions}`;
  }
}

/** Prior chat as plain text turns, starting from the first user message. */
function historyToInput(history: HistoryTurn[]): InputItem[] {
  const firstUser = history.findIndex((t) => t.role === 'user');
  if (firstUser === -1) return [];
  return history.slice(firstUser).map((t) => ({ role: t.role, content: t.text }));
}
