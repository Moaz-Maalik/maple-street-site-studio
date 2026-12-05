# Site Studio: notes

## The main decision

**I fixed the rules of the page first, and both the owner and the AI work inside them.** A page is a list of sections (header, text, menu, photos, hours, contact, banner), and each type has a fixed set of fields. There are only four ways to change a page: update, add, remove or move a section. A manual edit and an AI request both go through the same code, and the server checks the whole page before saving it. So:

- The AI can't break the page or build anything new. If it asks for something invalid, it gets told why and corrects itself.
- Anything outside these rules (fonts, booking forms, payments) needs a developer, on purpose. The AI tells her so and records the request, which gives us a list of what owners actually want.
- Adding a new section type is one entry in the section list plus one React view. The edit form, the "add section" menu, the checks and the AI's tools all come from that list.

## Choices and assumptions

- **TypeScript everywhere, one repo with three parts:** `shared` (the rules, used by both browser and server), `server` (Express, SQLite, AI; routes → controllers → services → models) and `client` (React, organised by feature; TanStack Query for server data, two small Zustand stores for toasts and highlights, no React context of our own).
- **AI changes apply straight away, with one-tap Undo**, instead of asking her to approve each one, because the brief says she watches the page change. Each AI reply is one change with one Undo, and the changed sections are highlighted.
- **"What changed" comes from comparing the page before and after**, not from what the AI says it did.
- **Undo reverses just that one change**, so her later edits elsewhere stay. If it would overwrite later work, it says so instead. History is never deleted; going back to an old version adds a new one.
- **The AI never makes up facts.** Prices, dates and similar details become `[placeholders]`, highlighted on the page for her to fill in.
- **Everything saves immediately** (SQLite). If she edits while the AI is working, both changes are kept.
- **AI:** OpenAI `gpt-5.5` at low reasoning effort, about 3 s per request. The model call is one small function, so switching providers is easy.
- **Assumptions:** one page and no login; photos are placeholders; at most one header, hours and contact section, and 30 sections in total; deleting a section has no "are you sure?", just Undo.

## What I left out

Login, publishing and image uploads (per the brief); themes, fonts and styling (code-only on purpose); rich text inside paragraphs; streaming chat replies; live co-editing; a second model provider (the model sits behind one function); a browser end-to-end test suite (see below).

## With another week

- Streaming assistant replies, and a "preview, then apply" mode for big AI changes (e.g. rewriting the whole page).
- Inline text editing directly on the page, alongside the form sheet.
- More section types (FAQ, testimonials, map/location, specials with dates), plus scheduled content ("show this banner until Dec 24").
- Saving form drafts locally so a closed tab mid-edit doesn't lose them.
- Run assistant turns in a background worker. Today the request stays open while the model and its tool calls run (3–10 s), and a server restart drops a turn halfway. With a job queue (e.g. BullMQ on Redis), the request returns at once, a worker runs the turn, and the browser gets the result over server-sent events or polling.
- Move the "one assistant turn per page at a time" lock from server memory (a `Set`) to Redis (`SET … NX` with an expiry). Then it works across several server processes, and clears itself if a process dies mid-turn.
- Playwright end-to-end tests at phone and desktop sizes, and a bigger eval set (real owner requests, run on every prompt or model change).

## At thousands of businesses

- **Tenancy and storage:** auth plus a `business_id` on every row; Postgres with indexes; revisions stored as ops plus periodic snapshots instead of a full snapshot each time.
- **AI cost and safety:** per-business rate limits and token budgets, prompt caching, a cheaper model for simple edits, and a moderation pass on public copy.
- **Product loop:** `unsupported_requests` across all businesses decides which section types to build next; section types are versioned and migrated (`schemaVersion` is already in the document).

## How I used AI tools

I used Claude to brainstorm first, then made the main decision myself: fix the system's constraints before writing any code. Letting the AI generate front-end code freely wasn't an option, so the schema comes first, and the owner designs her site within it. I gave Claude that system design. It built the boilerplate and the first version. Then I reviewed every part of it and pushed back where I disagreed:

- **What I changed after reviewing its code:** the structure of all three parts, plus bugs and gaps it had left. Front end: one hand-built context store replaced with TanStack Query and two small Zustand stores, and the code split by feature with a small UI kit. Back end: one 179-line app file and one 279-line store class split into routes, controllers, services and models. Shared package: the section list split into one file per section type. Bugs and gaps: one database query per chat message (N+1), no pagination for the chat, the owner's message lost if the AI call failed, missing database indexes, unneeded endpoints, and a section scrolling out of view while being moved. The later fixes are each their own commit, saying what was wrong and what changed.

I also asked how to measure whether the assistant is any good, which led to the eval set.

## How I convinced myself it works

- **69 automated tests** (`npm test`) cover the four operations and their failure cases, the change history and undo, the assistant loop (with a scripted model), the HTTP API, that every database lookup uses an index, and that listing doesn't make one query per item (N+1).
- **Tested by hand in a real browser** at desktop and phone sizes.
- **An eval against the real model** (`npm run eval`): 11 real owner requests, each checked on the resulting page. 11/11 pass on `gpt-5.5`, about 3 s per request.
- **Several edits in one message:** the model sends several tool calls per round (7 in the first round for a 10-edit message, 3 rounds in total, about 9 s), and the whole message is saved as one change with one Undo. If one edit is invalid, the rest still apply, and the model is told why so it can fix it or tell her. Covered by tests and an eval case.
