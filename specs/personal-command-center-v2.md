# Life Dashboard v2 — As-Built Specification

**Codename:** Command Center
**Status:** v1 fully implemented, unused (fresh database — 0 entries, 0 projects, empty profile as of 2026-07-06)
**Relation to v1 spec:** This document describes the system as it actually exists in code, file by file. It supersedes `personal-command-center-v1.md` as the reference for "what is true today" — v1 remains useful as the philosophy/rationale document. Nothing in v1's scope was cut; nothing beyond it was added. The implementation is a faithful, literal build of the spec.

---

## 1. What this system is

A single-user, single-page Next.js app that does exactly one non-trivial thing: assembles a person's recent history (goals, habits, avoidance patterns, yesterday's follow-through, project deadlines) into one text block and sends it to an LLM once per day, on click, to get back a structured plan. Everything else is CRUD to feed that one function honestly.

It is not an agent — there's no tool use, no multi-step reasoning, no memory extraction. It's "context assembly + one LLM call," and the code matches that description exactly: one function (`buildContext`) does all the thinking about what data matters, and one function (`generatePlan`) does the only network call in the app.

## 2. Stack (as installed)

| Layer | Actual version / package |
|---|---|
| Framework | Next.js **16.2.10**, App Router, React **19.2.4** |
| Language | TypeScript 5, strict mode on |
| Database | `better-sqlite3` ^12.11.1 — synchronous, file at `./data/life.db` (gitignored, WAL mode) |
| LLM client | `openai` ^6.45.0 npm client, pointed at a GLM-compatible endpoint via custom `baseURL` |
| Styling | Tailwind v4 (`@tailwindcss/postcss`), no component library, no custom theme |
| Fonts | Geist Sans / Geist Mono via `next/font/google` |

**Note on the Next.js version:** `AGENTS.md` at the repo root flags that this Next.js install has breaking changes relative to older training data (`node_modules/next/dist/docs/` exists locally with 4 doc sections — `01-app`, `02-pages`, `03-architecture`, `04-community`). Nothing in the current codebase appears to exercise anything exotic — it's plain App Router, server actions, and one route handler — but check those docs before adding anything unfamiliar (e.g. caching APIs, routing conventions) rather than assuming pre-2026 Next.js behavior.

Env vars (from `.env.local.example`, not committed with real values):
```
GLM_API_KEY=
GLM_BASE_URL=https://open.bigmodel.cn/api/paas/v4
GLM_MODEL=glm-5.2
DB_PATH=./data/life.db
```

## 3. File map (every file, what it does)

```
/app
  layout.tsx              Root layout: Geist fonts, metadata, <html>/<body> shell
  page.tsx                The dashboard (/) — server component, one big data-fetch + 4 panels
  today-form.tsx          "Today" panel: goals form + habit checkboxes/slider (2 separate <form>s)
  plan-panel.tsx          "Plan" panel: warnings list + rendered plan card
  generate-plan-button.tsx  Client component — the only client component in the app; calls POST /api/plan, router.refresh()
  projects-panel.tsx      "Projects" panel: inline edit-in-place forms + an "add new" form
  closeout-panel.tsx      "Close-out" panel: checkboxes against today's top 3 + note
  context/page.tsx        /context route — single textarea editing user_context, nothing else
  api/plan/route.ts       POST /api/plan — the one API route in the app
  globals.css             Tailwind entry + base styles
/lib
  db.ts                   better-sqlite3 singleton (survives HMR via globalThis), schema DDL, seed data — runs on import
  dates.ts                Bangkok-timezone date helpers: today(), daysAgo(), daysBetween(), weekday()
  context.ts              buildContext(date) — the heart of the system (see §5)
  glm.ts                  OpenAI-compatible client + generatePlan() + system prompt + JSON-repair retry
  actions.ts              All server actions (writes): saveDailyEntry, logHabit, upsertProject, deleteProject, saveCloseout, saveUserContext
  types.ts                Plain TS interfaces mirroring the SQLite rows, plus the LLM's Plan shape
/data
  life.db, life.db-shm, life.db-wal   SQLite + WAL files, gitignored
/specs
  personal-command-center-v1.md      Original spec (philosophy + design)
  personal-command-center-v2.md      This file (as-built)
```

No `drizzle`, no ORM — the v1 spec allowed either; the build took the "raw `better-sqlite3` is fine at this size" option. All queries are inline `db.prepare(...).run/get/all(...)` calls, mostly co-located in `page.tsx` (reads) and `actions.ts` (writes).

## 4. Data model (exact schema, `lib/db.ts`)

Six tables, created with `CREATE TABLE IF NOT EXISTS` on module load (no migration framework — matches v1 spec exactly):

- **`daily_entries`** — PK `date`. `task1` required, `task2`/`task3`/`health_action`/`build_action`/`avoiding` nullable. One row per day, upserted.
- **`habits`** — seeded once with 6 rows: Workout, Deep work, Content posted, Wim Hof breathing (all `boolean`), Sleep quality (`scale`), No wasted scrolling (`boolean`). `kind` distinguishes 0/1 booleans from 1–5 scale values, same `INTEGER value` column in `habit_logs` either way.
- **`habit_logs`** — composite PK `(date, habit_id)`, one row per habit per day.
- **`projects`** — soft-delete only: `deleteProject` sets `status = 'done'`, never `DELETE`s. Dashboard query filters `status != 'done'`; `buildContext` filters `status = 'active'` (so a `'paused'` project shows on the dashboard but is silent to the LLM — worth knowing if you ever add a "paused" project and wonder why the AI doesn't mention it).
- **`daily_plans`** — PK `date`, one plan per day, overwritten on regenerate. No history kept (matches v1 spec's "no plan history in v1").
- **`closeouts`** — PK `date`, three boolean flags + optional note.
- **`user_context`** — single row (`id = 1`, enforced by `CHECK`), one big text blob, hand-edited via `/context`.

All dates are `TEXT` in `YYYY-MM-DD` form, computed in **Asia/Bangkok** local time (`lib/dates.ts`), never UTC — a plan generated at 11pm belongs to "today," not tomorrow.

## 5. `buildContext(date)` — implementation detail (`lib/context.ts`)

This is the one function worth reading closely if you touch anything. It returns `{ context: string, warnings: string[] }` and does six things, all synchronous SQLite reads wrapped in an `async` signature (future-proofing only, per v1 spec):

1. **Profile** — `user_context` row, verbatim, or `"(no profile set)"`. Empty → warning.
2. **Today's entry** — `daily_entries` for `date`. Missing → warning "No goals entered today."
3. **Habits, last 7 days** — pre-computed, never raw rows. For each active habit:
   - `scale` kind: 7-day average + today's value if logged, else "not logged today".
   - `boolean` kind: `done/logged` fraction (e.g. `5/7` if all 7 days have rows, else `5/6 logged`) **plus** streak logic — walks backward from `date`, counts consecutive `value >= 1` days, and reports either the current streak length or the weekday the streak broke.
   - No habits logged in the last 3 days (today, yesterday, day before) → escalated warning "Habit logging has stopped."
4. **Avoidance log** — last 7 days of non-empty `avoiding` values, dated list. Deliberately **not** annotated when an item repeats — the system prompt instructs the model to notice repetition itself rather than the code flagging it.
5. **Yesterday: plan vs. actual** — the accountability diff. Pulls yesterday's `daily_entries` + `daily_plans` + `closeouts`, renders `[✓]`/`[✗]` against each stated task, plus what the plan recommended and the close-out note. Degrades gracefully through three levels: no entry yesterday → one line; entry but no close-out → warning + "No close-out recorded yesterday."; entry and close-out → full diff.
6. **Active projects** — `status = 'active'` only, with `D-{n}` or `OVERDUE by {n} days` computed from `deadline`.

Everything is concatenated into one Markdown-ish string (see v1 spec §6 for the exact template — the code matches it verbatim). `warnings[]` is returned separately for the UI banner but the warnings are *not* re-injected into the context string itself — the context building already encodes the same facts (e.g., "No goals entered today." appears directly in the Stated goals section), so the model sees them either way.

## 6. LLM integration (`lib/glm.ts`)

- Client is a module-level singleton (`glm ??= new OpenAI(...)`), instantiated lazily on first call, not at import time — so a missing `GLM_API_KEY` only breaks the `/api/plan` route, not the whole app.
- System prompt matches v1 spec's §7 exactly, including the JSON schema description embedded in the prompt text itself (not passed as a separate schema/tool parameter — this is a plain chat completion, not structured output/function calling).
- `temperature: 0.4`, `max_tokens: 1000`, no `response_format` param set (the spec allowed it "if supported"; the current code doesn't pass it — relies entirely on the prompt instruction "Respond ONLY with valid JSON").
- Resilience: `stripFences()` strips ` ```json ` / ` ``` ` wrappers before parsing. On `JSON.parse` failure, appends the assistant's bad response plus a corrective user message ("Your last response was not valid JSON...") and retries **once**. If the second attempt also fails to parse, the exception propagates up to the route handler uncaught by `generatePlan` itself.
- The route handler (`app/api/plan/route.ts`) catches only the `generatePlan()` call, wraps failures as a 502 with the error message — not the JSON-parse-retry exhaustion case specifically, just any thrown error.

## 7. Server actions vs. the one API route

Everything that writes to SQLite is a `"use server"` action in `lib/actions.ts`, called directly from `<form action={...}>` in the panel components (no client-side fetch, no client state for these forms — plain progressive-enhancement server actions). Each action ends with `revalidatePath("/")` (and `/context` for `saveUserContext`) so the dashboard re-renders from the DB after every write.

The **only** exception is plan generation: `GeneratePlanButton` (`app/generate-plan-button.tsx`) is the single `"use client"` component in the app, because it needs a loading spinner and inline error state around a `fetch("/api/plan", { method: "POST" })` call, then `router.refresh()`. This is deliberate — the spec calls for the plan to be generated only on explicit click, never on page load, so it can't be a plain server action baked into the initial render.

## 8. Dashboard composition (`app/page.tsx`)

Server component, `export const dynamic = "force-dynamic"` (so it's never statically cached — every load re-reads SQLite and re-runs `buildContext`, which is cheap since it's local file reads). It fetches everything up front — today's entry, active habits + today's logs, today's plan (if any, parsed from `plan_json`), non-done projects, today's and yesterday's close-outs — then hands slices of that to four panels in fixed order: Today → Plan → Projects → Close-out, plus a header link to `/context`. No client-side routing state, no tabs, no modals — matches v1 spec's "four zones, top to bottom."

`yesterdayClosedOut` is computed as `!yesterdayEntry || !!yesterdayCloseout` — i.e., "yesterday counts as closed out" if either there was nothing to close out, or it was closed out. This is what drives the "Yesterday was never closed out" banner in `CloseoutPanel`.

## 9. What's genuinely not built (confirmed absent, not just "out of scope on paper")

- No tests of any kind (no test runner in `package.json`, no `*.test.ts` files).
- No auth, no multi-user — single hardcoded `user_context` row, single SQLite file.
- No Obsidian sync, no Telegram pings, no calendar integration, no VPS/Tailscale deploy config — all still parked per v1 §11.
- No plan history — `daily_plans` only ever holds the latest plan per date, overwritten on regenerate.
- No `response_format: json_object` — JSON compliance is prompt-enforced only, with a one-shot retry.
- No structured logging, no error tracking service — errors either throw (uncaught → Next.js default error handling) or are caught and returned as a JSON `{ error }` body with a 502.

## 10. Current state of the data (as of 2026-07-06)

The app is fully wired but has never been used: `daily_entries`, `habit_logs`, `daily_plans`, and `closeouts` all have 0 rows; `projects` is empty; `user_context.content` is `''`. The habits table has its 6 seeded rows. This means: opening the dashboard today would show every warning at once ("User profile is empty," "No goals entered today," "No habits logged today," "Habit logging has stopped," "No close-out recorded yesterday"), and `buildContext` would degrade every section to its empty-state string. That's expected per v1 §6's edge-case table ("Fresh install, no history... plan will be generic for ~3 days, that's fine") — the two-week usage clock (v1 §9, Day 4–17) hasn't started yet.

## 11. If you're about to change something

- Touch `buildContext` → check `lib/context.ts` in full; it's ~150 lines and every section has a graceful-degradation branch tested against "no data yet." Breaking one silently degrades the AI's output quality without throwing an error.
- Touch the plan schema → update three places in lockstep: `lib/types.ts` (`Plan` interface), the system prompt schema block in `lib/glm.ts`, and the rendering in `app/plan-panel.tsx`. Nothing enforces these stay in sync (no Zod, no shared schema source).
- Add a table/column → edit the `CREATE TABLE IF NOT EXISTS` block in `lib/db.ts` directly; there's no migration tool, so existing `.db` files won't get new columns automatically (SQLite's `IF NOT EXISTS` won't `ALTER` existing tables).
