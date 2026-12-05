# Site Studio

A website editor for a small business, with an AI helper. The demo page is **Maple Street Bakery**.

- **Edit by hand.** Tap any section to edit it (it previews live), add a section between any two, move sections, delete one (with Undo).
- **Or just ask.** The assistant panel takes requests like *"we are closed Mondays now"*. You watch the page change, see an exact list of what changed, and can undo it with one tap.
- **Stay in control.** Every change (yours, the assistant's, undos) is in **History**. You can undo any single change, or put the whole page back to any earlier version.
- **Nothing is lost.** Everything is saved to SQLite as you go.

The design notes, decisions and trade-offs are in **[NOTES.md](NOTES.md)**.

---

## Run it

Requires **Node 22.13+** (Node 24 recommended, see `.nvmrc`). It uses Node's built-in SQLite, so there is nothing native to compile.

```bash
cp .env.example .env        # then put your key in OPENAI_API_KEY (optional, see below)
npm install && npm start    # → http://localhost:8787
```

**With Docker** (no Node needed):

```bash
cp .env.example .env        # optional
docker compose up --build   # → http://localhost:8787
```

The sample bakery page is created on first start. To start over: `npm run reset-data` (or `docker compose down -v`).

### The API key

| Setting | |
|---|---|
| `OPENAI_API_KEY` | Turns the assistant on. It is read only by the server and never sent to the browser. **Without it, everything except the assistant still works.** |
| `OPENAI_MODEL` | Default `gpt-5.5`. `gpt-5.4-mini` is faster and cheaper. |
| `AI_EFFORT` | Reasoning effort: `low` (default, about 3–4 s per request), `none`, `medium` or `high` |
| `PORT`, `DATABASE_PATH` | Default `8787`, `data/site-studio.db` |

No other accounts or paid services are needed.

### Develop

```bash
npm run dev         # Vite on :5173 (hot reload) + API on :8787
npm test            # unit + API tests (vitest, scripted model, free)
npm run eval        # 11 real owner requests against the real model (uses your API key)
npm run typecheck   # all three packages
```

---

## How it's put together

One repo with npm workspaces and three TypeScript packages:

```
shared/   Code both sides run: the section catalog (sections/, one file per type: zod schema
          + form fields), the 4 page operations (ops.ts), page validation (page.ts),
          the API types (api.ts), and the sample page (fixtures/).
          The browser and the server import the same code, so they can never disagree.
server/   Express API, SQLite storage with full revision history, and the assistant (see below).
client/   React (Vite) editor, organised by feature (see below).
```

**Server layout.** A request goes routes → controller → service → model, and each layer only calls the one below it.

```
server/src/
  index.ts        Starts the server: config, database, services, app
  app.ts          Express set-up: JSON body, /api routes, the built client, error handler
  routes/         URL → controller method
  controllers/    The only code that sees req/res: check input, call a service, send JSON
  validators/     zod schemas for each request's body, query and params
  services/       Business rules, no Express and no SQL. page (commit), revision (history,
                  undo, restore), assistant (one chat turn)
  models/         One file per table: the row type and its SQL. The only code with SQL
  db/             Connection, transactions, migrations, the sample page seed
  ai/             The OpenAI call, system prompt, tools and the tool loop
  middlewares/    The error handler
  lib/            Small helpers: errors, request parsing, logging, diff ("what changed"), revert (selective undo)
```

The page, section and op types are not in `models/`. They live in `shared/`, because the browser and the assistant use them too.

**Client layout.** Features never import each other; `app/` is where they're put together.

```
client/src/
  app/            App shell: providers, layout (top bar, side panel), global styles
  components/ui/  Small UI kit: Button, Sheet, Pill, Notice, Toaster
  features/
    page/         The page canvas and how each section type looks (sections/, one file per type)
    editor/       Editing by hand: useEditor(), the edit sheet, the add-section picker
    assistant/    The chat
    history/      History, undo/redo and restore, change cards
  lib/            API client, query client and keys
  stores/         Toasts and section highlight (Zustand)
  hooks/, utils/  Small shared helpers
```

State lives in three places: **server data** (page, chat, history) in TanStack Query, **shared UI state** (toasts, highlight) in two small Zustand stores, and **local UI state** (the open form, the active tab) in `useState`. There's no React context of our own.

**The schema is the contract.** A page is an ordered list of typed sections (`hero`, `text`, `menu`, `gallery`, `hours`, `contact`, `banner`). There are exactly four ways to change one:

| Operation | Used by the editor when… | Used by the assistant as tool… |
|---|---|---|
| `update_section` | you save a section | `update_section` |
| `add_section` | you add a section | `add_section` |
| `remove_section` | you delete a section | `remove_section` |
| `move_section` | you tap Move up / down | `move_section` |

Every change, manual or AI, goes through the same `applyOp()` and is re-validated against the schema on the server before it's saved. The assistant cannot write HTML, CSS or anything outside the schema. When asked for something the schema can't express (a booking form, a new font), it says that needs a developer and records the request in the `unsupported_requests` table. That list is a ready-made roadmap.

### Adding a new kind of section (developer task)

1. Add a file in [shared/src/sections/](shared/src/sections/) (copy `banner.ts`): zod schema, defaults, form fields, label and description. List it in `sectionDefinitions` in `sections/index.ts`.
2. Add a component for it in [client/src/features/page/sections/](client/src/features/page/sections/) and register it in `index.tsx`. The build fails until you do.

The edit form, the "add section" picker, validation, change descriptions and the assistant's catalog and tools all update automatically.

### API

| | |
|---|---|
| `GET  /api/pages/:id` | Current page + version |
| `POST /api/pages/:id/ops` | `{ ops: Op[] }`: manual edits, applied to the latest version |
| `POST /api/pages/:id/chat` | `{ message }`: one assistant turn, saved as one revision. Optional `Idempotency-Key` header: a retry with the same key returns the first result instead of applying it twice |
| `GET  /api/pages/:id/messages` | The chat, latest 50 messages in chat order, with each message's change. Returns `{ items, nextBefore }`; pass `?before=<nextBefore>` for earlier ones |
| `GET  /api/pages/:id/revisions` | History, newest first, 50 at a time, with what changed in each. Returns `{ items, nextBefore }`; pass `?before=<nextBefore>` for older ones |
| `POST /api/pages/:id/revisions/:rev/undo` | Selective undo of one change (409 if it would lose later work) |
| `POST /api/pages/:id/revisions/:rev/restore` | Put the whole page back to that version (as a new revision) |
