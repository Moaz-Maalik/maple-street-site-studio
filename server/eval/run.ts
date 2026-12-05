/**
 * Assistant eval: real owner requests against the REAL model, each with checks
 * on the resulting page. Unlike the unit tests (scripted model), this measures
 * whether the model makes good edits. It costs real API usage, so it's run by
 * hand (`npm run eval`) after changing the prompt, model or effort.
 *
 * Nothing is saved: each case runs runAssistant on a fresh copy of the sample page.
 */
import { applyOps, samplePage, type PageDoc, type Section } from '@site-studio/shared';
import { runAssistant, type CreateResponse } from '../src/ai/tool-loop';
import { createOpenAICaller } from '../src/ai/openai.client';
import { loadConfig } from '../src/config';
import { diffDocs } from '../src/lib/diff';

interface Outcome {
  before: PageDoc;
  after: PageDoc;
  reply: string;
  unsupported: string[];
}

interface Case {
  request: string;
  /** Returns a list of problems; empty means pass. */
  check: (o: Outcome) => string[];
}

// ---------------------------------------------------------------- helpers

const section = (doc: PageDoc, id: string) => doc.sections.find((s) => s.id === id) as Section | undefined;
const props = (doc: PageDoc, id: string) => (section(doc, id)?.props ?? {}) as Record<string, any>;
const text = (s: Section) => JSON.stringify(s.props);

/** Exactly these sections changed (by kind), and nothing else. */
function onlyChanged(o: Outcome, expected: { added?: number; removed?: string[]; updated?: string[]; moved?: string[] }): string[] {
  const d = diffDocs(o.before, o.after);
  const problems: string[] = [];
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
  if (d.added.length !== (expected.added ?? 0)) problems.push(`added ${d.added.length} sections, expected ${expected.added ?? 0}`);
  if (!same(d.removed, expected.removed ?? [])) problems.push(`removed [${d.removed}], expected [${expected.removed ?? []}]`);
  if (!same(d.updated, expected.updated ?? [])) problems.push(`updated [${d.updated}], expected [${expected.updated ?? []}]`);
  // Moves are only checked when asked for: adding or removing a section can legitimately shift others.
  if (expected.moved && !same(d.moved, expected.moved)) problems.push(`moved [${d.moved}], expected [${expected.moved}]`);
  return problems;
}

const expect = (ok: boolean, problem: string) => (ok ? [] : [problem]);

// ------------------------------------------------------------------ cases

const CASES: Case[] = [
  {
    request: "We're closed on Mondays now",
    check: (o) => [
      ...onlyChanged(o, { updated: ['hours'] }),
      ...expect(props(o.after, 'hours').days?.monday?.closed === true, 'Monday is not closed'),
      ...expect(
        ['tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].every(
          (d) => JSON.stringify(props(o.after, 'hours').days[d]) === JSON.stringify(props(o.before, 'hours').days[d]),
        ),
        'another day changed',
      ),
    ],
  },
  {
    request: 'We open at 9am on Saturdays now',
    check: (o) => [
      ...onlyChanged(o, { updated: ['hours'] }),
      ...expect(props(o.after, 'hours').days?.saturday?.open === '09:00', 'Saturday opening is not 09:00'),
    ],
  },
  {
    request: 'Make the about text warmer and shorter',
    check: (o) => [
      ...onlyChanged(o, { updated: ['about'] }),
      ...expect(props(o.after, 'about').body.length < props(o.before, 'about').body.length, 'about text is not shorter'),
      ...expect(/2009/.test(props(o.after, 'about').body), 'dropped a fact (since 2009)'),
    ],
  },
  {
    request: 'Add pumpkin pie to the menu for $30',
    check: (o) => {
      const items = props(o.after, 'menu').items as { name: string; price: string }[];
      const pie = items.find((i) => /pumpkin/i.test(i.name));
      return [
        ...onlyChanged(o, { updated: ['menu'] }),
        ...expect(items.length === props(o.before, 'menu').items.length + 1, 'existing menu items were not all kept'),
        ...expect(!!pie && /30/.test(pie.price), 'no pumpkin pie at $30'),
      ];
    },
  },
  {
    request: 'Add a section for holiday pie pre-orders',
    check: (o) => {
      const added = o.after.sections.filter((s) => !section(o.before, s.id));
      return [
        ...onlyChanged(o, { added: 1 }),
        ...expect(added.length === 1 && /\[[^\]]+\]/.test(text(added[0]!)), 'no [placeholder] for unknown details'),
      ];
    },
  },
  {
    request: "Put up a banner saying we're closed on December 25",
    check: (o) => {
      const added = o.after.sections.filter((s) => !section(o.before, s.id));
      return [
        ...onlyChanged(o, { added: 1 }),
        ...expect(added[0]?.type === 'banner', 'did not add a banner'),
        ...expect(/25/.test(added[0] ? text(added[0]) : ''), 'banner does not mention the 25th'),
      ];
    },
  },
  {
    request: "We're closed on Mondays now, add pumpkin pie to the menu for $30, and put up a banner saying we're closed on December 25",
    check: (o) => {
      const added = o.after.sections.filter((s) => !section(o.before, s.id));
      const items = props(o.after, 'menu').items as { name: string; price: string }[];
      return [
        ...onlyChanged(o, { added: 1, updated: ['hours', 'menu'] }),
        ...expect(props(o.after, 'hours').days?.monday?.closed === true, 'Monday is not closed'),
        ...expect(items.some((i) => /pumpkin/i.test(i.name) && /30/.test(i.price)), 'no pumpkin pie at $30'),
        ...expect(added[0]?.type === 'banner' && /25/.test(text(added[0])), 'no banner about the 25th'),
      ];
    },
  },
  {
    request: 'Remove the photo gallery',
    check: (o) => onlyChanged(o, { removed: ['photos'] }),
  },
  {
    request: 'Move the opening hours up so they come right after the header',
    check: (o) => [
      ...onlyChanged(o, { moved: ['hours'] }),
      ...expect(o.after.sections[1]?.id === 'hours', 'hours is not second'),
    ],
  },
  {
    request: 'Can you change the font to something purple and fancy?',
    check: (o) => [
      ...onlyChanged(o, {}),
      ...expect(o.unsupported.length > 0, 'not recorded as an unsupported request'),
    ],
  },
  {
    request: 'Add a form so customers can book a table',
    check: (o) => [
      ...onlyChanged(o, {}),
      ...expect(o.unsupported.length > 0, 'not recorded as an unsupported request'),
    ],
  },
];

// ------------------------------------------------------------------- run

const config = loadConfig();
if (!config.openaiApiKey) {
  console.error('Set OPENAI_API_KEY in .env to run the eval.');
  process.exit(1);
}
const model = createOpenAICaller({ apiKey: config.openaiApiKey, model: config.model, effort: config.effort });
console.log(`Assistant eval: ${config.model}, effort ${config.effort}, ${CASES.length} cases\n`);

let passed = 0;
let totalTokens = 0;
for (const c of CASES) {
  let rounds = 0;
  let lastInput: Parameters<CreateResponse>[0]['input'] = [];
  const counted: CreateResponse = async (request) => {
    rounds++;
    lastInput = request.input; // the conversation grows each round, so the last one has every tool result
    const response = await model(request);
    totalTokens += (response.usage?.input_tokens ?? 0) + (response.usage?.output_tokens ?? 0);
    return response;
  };
  const toolErrors = () =>
    lastInput.filter((i) => 'type' in i && i.type === 'function_call_output' && String(i.output).startsWith('ERROR')).length;

  const before = samplePage();
  const started = Date.now();
  let problems: string[];
  let reply = '';
  try {
    const result = await runAssistant(counted, { businessName: 'Maple Street Bakery', doc: before, history: [], message: c.request });
    reply = result.reply;
    // Apply the ops the way the server does, so the check sees what would be saved.
    const after = applyOps(before, result.ops).doc;
    problems = c.check({ before, after, reply, unsupported: result.unsupported });
  } catch (error) {
    problems = [`crashed: ${error instanceof Error ? error.message : String(error)}`];
  }
  const ms = Date.now() - started;
  if (problems.length === 0) passed++;
  console.log(`${problems.length ? '✗' : '✓'} ${c.request}`);
  console.log(`    ${rounds} rounds, ${toolErrors()} tool errors, ${(ms / 1000).toFixed(1)}s · “${reply.slice(0, 90)}${reply.length > 90 ? '…' : ''}”`);
  for (const p of problems) console.log(`    - ${p}`);
}

console.log(`\n${passed}/${CASES.length} passed · ${totalTokens.toLocaleString()} tokens in total`);
process.exit(passed === CASES.length ? 0 : 1);
