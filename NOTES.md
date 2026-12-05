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

Login, publishing and image uploads (per the brief); themes, fonts and styling (code-only on purpose); rich text inside paragraphs; streaming chat replies; live co-editing; a second model provider (the model sits behind one function); database indexes (no difference at this size); a browser end-to-end test suite (see below).

## With another week

- Streaming assistant replies, and a "preview, then apply" mode for big AI changes (e.g. rewriting the whole page).
- Inline text editing directly on the page, alongside the form sheet.
- More section types (FAQ, testimonials, map/location, specials with dates), plus scheduled content ("show this banner until Dec 24").
- Saving form drafts locally so a closed tab mid-edit doesn't lose them.
- Playwright end-to-end tests at phone and desktop sizes, and a bigger eval set (real owner requests, run on every prompt or model change).

## At thousands of businesses

- **Tenancy and storage:** auth plus a `business_id` on every row; Postgres with indexes; revisions stored as ops plus periodic snapshots instead of a full snapshot each time.
- **AI cost and safety:** per-business rate limits and token budgets, prompt caching, a cheaper model for simple edits, and a moderation pass on public copy.
- **Product loop:** `unsupported_requests` across all businesses decides which section types to build next; section types are versioned and migrated (`schemaVersion` is already in the document).

## How I used AI tools

I used Claude to brainstorm first, then made the main decision myself: fix the system's constraints before writing any code. Letting the AI generate front-end code freely wasn't an option, so the schema comes first, and the owner designs her site within it. I gave Claude that system design. It built the boilerplate and the first version, then I reviewed the code and pushed back on the design where I disagreed. For example, I replaced its single hand-built state store with TanStack Query, split both the front end and the back end into clear layers, removed endpoints and code that weren't needed, and kept things simple where it had over-built (database indexes, for one). I also asked how to measure whether the assistant is any good, which led to the eval set.

## How I convinced myself it works

- **54 automated tests** (`npm test`) cover the four operations and their failure cases, the change history and undo, the assistant loop (with a scripted model), and the HTTP API.
- **Tested by hand in a real browser** at desktop and phone sizes.
- **An eval against the real model** (`npm run eval`): 10 real owner requests, each checked on the resulting page. 10/10 pass on `gpt-5.5`, about 3 s per request.
