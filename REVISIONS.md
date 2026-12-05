# Revisions

Changes collected while reviewing the code. All done on 2026-12-04; typecheck, 54 tests and the eval pass.

**Heads-up:** the database schema changed (new `changes` column, no indexes). The old database was moved to `data/backup-before-revisions/`, and a fresh sample page was created. Delete that folder once you don't need it.

| # | Change | Area | Status |
|---|---|---|---|
| 1 | Replace `StudioProvider` with TanStack Query | client | **Done** |
| 2 | Remove `GET /api/config` | client, server, shared | **Done** |
| 3 | Keep feature folders; rename `client/src/sections/` to `site/` | client | **Done** |
| 4 | Paginate history and store each revision's `changes` | server, client | **Done** |
| 5 | Remove `GET /api/pages/:id/unsupported-requests` (no UI used it) | server | **Done** |
| 6 | An eval set for the assistant | server | **Done** (10/10) |
| 7 | Remove the two `CREATE INDEX` lines from the schema | server | **Done** |
| 8 | Move the server-only files out of `shared/` (`diff`, `revert`) | shared, server | **Done** |
| 9 | Restructure the client by feature, add a UI kit, put each kind of state in the right place | client | **Done** |
| 10 | Split the server into routes, controllers, services and models | server | **Done** |
| 11 | Split the section catalog into one file per type | shared | **Done** |
| 12 | Add the database indexes back, as a new migration | server | **Done** |

---

## 1. Replace `StudioProvider` with TanStack Query

**Why:**
- One context holds all state, so any change (a toast, a highlight, the save status) re-renders every `useStudio()` consumer.
- Loading and error states, re-fetching, optimistic updates and rollback are all written by hand in one growing file.
- Its data isn't keyed (one page, one list), and it mixes server data with UI state.

**Done as planned**, with these details:
- Chat is *not* in the write scope, so her edits don't wait behind a slow assistant turn. The server applies the assistant's ops on top of whatever was saved meanwhile.
- Queries treat cached data as fresh for 30 s (`staleTime`). Without it, opening History re-fetched the page for no reason, which the browser test caught.
- "Saving…" comes from `useIsMutating`. The old "Couldn't save" state is gone: a failed save shows a toast and re-fetches the real page.

**Plan:**
- Add `QueryClientProvider` in `main.tsx`.
- **Queries:** `usePage(id)`, `useRevisions(id)` and `useMessages(id)`, with keys `['page', id]`, `['revisions', id]` and `['messages', id]`.
- **Mutations:** `useApplyOps`, `useSendMessage`, `useUndo`, `useRestore`.
  - **Optimistic update:** `onMutate` runs the shared `applyOps` on the cached page, `onError` rolls back, and `onSuccess` writes the server's page into the cache.
  - **Save order:** all page writes share `scope: { id: 'page-<id>' }` so they run one after another. This replaces the hand-built save queue.
  - **After undo/restore:** invalidate `revisions` and `messages` instead of re-fetching them by hand.
- Toasts and highlight aren't server data. Move them to a small `UiProvider`, or local state.
- Delete `studio.tsx`.

## 2. Remove `GET /api/config`

**Why:** Its only job is to show "assistant is off" before she types. The `model` field isn't shown anywhere. `POST /chat` already returns 503 when there's no key, so this is an extra request for little benefit.

**Done:** removed the route, `ConfigDTO`, the `model` dependency of `createApp`, the `config` state in `studio.tsx`, and the "off" notice in `ChatPanel`. Without a key, sending a message returns 503 "The assistant is off. Add OPENAI_API_KEY to .env and restart.", shown as a toast. Typecheck and 52 tests pass.

## 3. Folder structure: keep the feature folders, rename `sections/` to `site/`

**Considered:** flattening everything into `components/<Name>/<Name>.tsx`.

**Why not:**
- Most components are a single file. A folder for each one adds a level of nesting (`components/Toasts/Toasts.tsx`) without grouping anything.
- The current folders separate code that changes for different reasons:
  - `sections/` is the **website itself**: what visitors would see. It's the only client folder a developer touches when adding a section type, and a future "publish" step would reuse it as-is. It must not depend on editor code.
  - `editor/` is manual editing; `EditSheet`, `Fields` and `AddSectionSheet` change together.
  - `panel/` is the assistant and history.
  Flattening would hide that boundary.

**The real problem is the name.** `client/src/sections/` sounds like `shared/src/sections.ts` but is a different thing: the visual renderers, not the schema.

**Done:** renamed `client/src/sections/` to `client/src/site/`. Update the README, NOTES and the comment in `shared/src/sections.ts`.

## 4. Paginate history and store each revision's `changes`

**Why:**
- History is capped at 100 revisions with no way to load older ones.
- Each history request parses up to 101 full snapshots and diffs them, every time.

**Plan:**
- Add a `changes` column, written once when the revision is saved.
- Add `GET …/revisions?before=<version>&limit=50`.
- Use `useInfiniteQuery` and a "Load more" button in History.

## 5. Remove the unsupported-requests route

**Done.** No screen used it. The assistant still records these requests in the `unsupported_requests` table (the `note_unsupported_request` tool), and the test checks the table directly.

## 6. An eval set for the assistant

**Why:** The automated tests check the *mechanics* of the loop with a scripted model. They don't check whether the real model makes *good* changes.

**Done:** `npm run eval` ([server/eval/run.ts](server/eval/run.ts)) runs 10 cases. 10/10 pass on `gpt-5.5`, low effort, about 3 s each, about 75k tokens per run. The first run found a broken *test case* (the sample already opens at 8 on Saturdays). It also showed the model replying "Done" when nothing changed, which is exactly why "what changed" comes from the diff.

**Original plan:**
- Write about 20–30 real owner requests, each with checks on the result:
  - "closed Mondays" → exactly one change: `hours.monday.closed = true`, and nothing else
  - "new pie section" → a section is added and every price or date is a `[placeholder]`
  - "purple font" → no changes, and one unsupported request logged
- Run them against the real model with `npm run eval`, and report pass rate, rounds, tool errors, latency and cost.
- Run it whenever the prompt, model or effort changes.

## 7. Remove the two `CREATE INDEX` lines

**Later reversed:** see item 12.

**Why:** They're simpler to explain without them, and they make no difference at take-home scale. Add a comment in `db.ts` that indexes on `revisions(reverts_revision_id)` and `chat_messages(page_id, id)` come back when there's real data volume.

**Keep `UNIQUE (page_id, version)`.** It isn't there for speed. It's a safety rule: two saves can never both create version 10 of the same page.

**Plan:**
- Delete `revisions_reverts` and `chat_messages_page` from the migration in `db.ts`, and add the comment.
- Delete `data/site-studio.db` (or run `npm run reset-data`) so the schema is recreated.
- Run the tests.

## 8. Move the server-only files out of `shared/`

**Why:** `shared/` should hold only code that **both** sides run. Today it also has three files only the server runs:

| File | Used by |
|---|---|
| `diff.ts` | `server/src/store.ts` only. The client just receives the result (`changes`) |
| `revert.ts` | `server/src/store.ts` only |
| `sample.ts` | `samplePage()` is server-only; the client only needs `SAMPLE_PAGE_ID` |

Moving them makes the rule easy to state in an interview: *shared = the schema, the four ops, validation and the wire types.*

**Done:** moved `diff.ts` and `revert.ts` to `server/src/history/` (tests to `server/test/diff-revert.test.ts`), and the `ChangeItem` types to `shared/src/api.ts`.

**Changed from the plan:** `sample.ts` stays in shared. The shared tests use the sample page as their fixture, and the client needs its id.

**Not done:** the optional simpler move detection. The current one stays.

**Optional:** `diffDocs` uses a "longest increasing subsequence" so that moving one section reports one move, not every section in between. It's correct but takes time to explain. A simpler rule, "moved = its position changed and it wasn't added or removed", would over-report moves in rare cases.

## 9. Restructure the client by feature, and put each kind of state in the right place

**Why:** The client looked hand-rolled: no shared UI components (raw `<button className="btn btn--small">` everywhere), every feature's API in one `queries.ts`, editor logic inside `App.tsx`, one 326-line stylesheet, and toasts and highlight kept in a React context.

**State audit:**

| State | Kind | Before | Now |
|---|---|---|---|
| Page, chat, history | Server state | TanStack Query | TanStack Query, split per feature |
| Toasts, highlighted sections | Shared UI state | React context (`UiProvider`) | Two small Zustand stores (`stores/`). No provider, components re-render only for what they read, and mutation callbacks can call `toast.error()` without hooks |
| Open form and its draft, picker, tab, phone panel | Local UI state | `useState` mixed into `App.tsx` | `useState`, with the editor logic in `useEditor()` |

**Done:** the feature-based layout in the README (`app/`, `components/ui/`, `features/{page,editor,assistant,history}`, `lib/`, `stores/`, `hooks/`, `utils/`).
- Features never import each other. `App.tsx` connects them: for example, the chat gets its change card through a `renderChange` prop, and the editor gets `commit` instead of importing the page's save hook.
- Section views are one file per type (`features/page/sections/`).
- CSS is split per layer: global, layout, UI kit, and one file per feature.
- No ESLint rule enforces the import boundary yet (the repo has no ESLint set-up). That's the next step; for now it's checked by hand.

## 10. Split the server into routes, controllers, services and models

**Why:** Two files did almost everything.
- `app.ts` (179 lines) set up Express, held all 7 routes, checked input, contained the chat's business logic (the one-turn-per-page lock, chat history, calling the model, "your page changed while I was working"), served the client and handled errors.
- `store.ts` (279 lines) was one class mixing SQL for four tables with business rules (commit, undo, restore).

**Done:** the common Express layout, routes → controllers → services → models (see the README).

| Layer | Job | Rule |
|---|---|---|
| `routes/` | URL → controller method | Nothing else |
| `controllers/` | Check input with `validators/`, call a service, send JSON | The only code that sees `req`/`res` |
| `services/` | Business rules: commit, undo/restore, a chat turn | No Express, no SQL; owns transactions |
| `models/` | One file per table: row type + SQL | The only code with SQL |

- Dependencies are passed in by hand (`createServices({ db, createResponse, log })`), no DI library. Tests pass a scripted model the same way.
- Domain types (page, sections, ops) stay in `shared/`; `models/` is only the database side.
- `app.ts` is now 28 lines; the largest service is about 100.
- Behaviour is unchanged: same routes and responses, all 54 tests pass (moved to `test/services/`, `test/ai/`, `test/lib/`), and the eval is 10/10.
- Small improvement on the way: listing history no longer loads every revision's full page snapshot, only the columns it shows.

**Changed from the proposal:** there's no `validate` middleware. Express 5 makes `req.query` read-only, and middleware-checked input loses its types in the controller. Instead each controller calls `parse(schema, req.body)` (one line, fully typed), and bad input still becomes a 400 in one place.

## 11. Split the section catalog into one file per type

**Why:** `shared/` was already small (about 790 lines) and mostly well-shaped. The one real problem was `sections.ts`: 341 lines holding the field types, the shared schema pieces, all 7 section types and the list of types. That file is where the app is extended, yet adding a section meant editing the middle of it, while the client already had one file per section view.

**Done:**
- `sections/`: one file per type (`hero.ts`, `text.ts`, `menu.ts`, `gallery.ts`, `hours.ts`, `contact.ts`, `banner.ts`), plus `define.ts` (`SectionDefinition`, `FieldSpec`), `schema-helpers.ts` (`text()`, `requiredText()`, `time`, `headingField`) and `index.ts` (the list of types and its helpers).
- `errors.ts`: `ValidationError` and the zod error formatting, moved out of `page.ts`.
- Renamed `util.ts` to `utils.ts` and `sample.ts` to `fixtures/sample-page.ts`.
- `page.ts`, `ops.ts` and `api.ts` stay single files: a folder for one file adds nesting without grouping anything.

**Not done:** splitting `shared/` into several packages, or subpath exports (`@site-studio/shared/sections`). Both suit large monorepos; here they'd add set-up for no gain.

**Checked:** every import is still `from '@site-studio/shared'`, so no client or server code changed. Typecheck and the 54 tests pass. The AI system prompt, every section's JSON schema, defaults and fields, the sample page and the list of exports are byte-for-byte identical before and after.

Adding a section type is now: a new file in `shared/src/sections/`, one line in `sections/index.ts`, and one view in `client/src/features/page/sections/`.

## 12. Add the database indexes back, as a new migration

**Why:** Item 7 removed them to keep things simple, but without them three lookups read the whole table. That's invisible with one page and wrong for a real product, and an index costs one line.

**Done:** a second migration in [server/src/db/migrations.ts](server/src/db/migrations.ts). It's a new migration rather than an edit to the first one, so databases that already exist pick it up on the next start.

| Index | Used for |
|---|---|
| `revisions_by_reverted_revision (reverts_revision_id)` | "Has this change been undone?", asked for every change shown in history and chat |
| `chat_messages_by_page (page_id, id)` | The latest chat messages for a page |
| `unsupported_requests_by_page (page_id, id)` | A page's unsupported requests, newest first |

No other index is needed: `revisions (page_id, version)` is already covered by its `UNIQUE` constraint, and every `id` is the primary key.

**Checked:**
- New tests ([server/test/db/migrations.test.ts](server/test/db/migrations.test.ts)): every query the models make is answered through an index (checked with `EXPLAIN QUERY PLAN`), and an existing version-1 database gets the indexes and keeps its data. Without the migration, exactly those tests fail. 62 tests pass.
- The real database upgraded to version 2 on restart, with its history intact.

