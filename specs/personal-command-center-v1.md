# Life Dashboard v1 — Specification

**Codename:** Command Center
**Goal:** Prove you can build an AI system that measurably helps you, before selling agents to anyone else.
**Constraint:** Brutally simple. Ships in 3 days. Used daily for 2+ weeks before any feature earns expansion.

---

## 1. Philosophy & Core Insight

This is **not an agent**. It is **context assembly + one LLM call**.

The entire quality of the system lives in one function: `buildContext(date)`. Every other component — forms, trackers, dashboard — exists only to feed that function with honest data. Design decisions flow from this.

The key mechanism: **bluntness comes from data, not instructions.** The model can only be usefully direct if it can see the diff between stated intent and actual behavior ("You listed X as a top-3 task three days running and it's still open"). Therefore the system must capture:

1. What you said you'd do (morning entry)
2. What you actually did (evening close-out)
3. What you admit to avoiding (avoidance log)

Without #2 and #3, the AI planner degrades into a horoscope generator.

---

## 2. Scope

### In scope (v1)

| #   | Feature           | Description                                                                                                |
| --- | ----------------- | ---------------------------------------------------------------------------------------------------------- |
| 1   | Daily goals input | Form: top 3 tasks, one health action, one build/business action, one thing being avoided                   |
| 2   | Habit tracker     | Daily log: workout, deep work, content posted, Wim Hof breathing, sleep quality (1–5), no wasted scrolling |
| 3   | Project tracker   | List: name, status, next action, deadline. Initially tracks only the current gauntlet project              |
| 4   | AI daily planner  | One button → GLM 5.2 call → structured daily plan                                                          |
| 5   | Evening close-out | Checkboxes against today's top 3. ~30 seconds of input. **The feature that makes the AI useful**           |
| 6   | Dashboard         | One page showing everything                                                                                |
| 7   | User context      | Single hand-edited markdown blob about Leon, injected verbatim into prompts                                |

### Explicitly out of scope (v1)

- Auth, teams, multi-user
- Animations, design polish beyond legibility
- Agent frameworks, tool use, multi-step reasoning
- Memory extraction, embeddings, fact databases
- Obsidian sync (later)
- Google Calendar / Weekly Scheduler integration (later)
- VPS deployment (localhost first; Hostinger + Tailscale is a one-hour job _later_)
- Clock-time schedules from the LLM (it has no calendar access — confident fiction)

---

## 3. Stack

| Layer       | Choice                                   | Rationale                                                                                                        |
| ----------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Framework   | Next.js (App Router)                     | Server actions for all writes; zero client state management                                                      |
| Database    | SQLite via `better-sqlite3`              | Synchronous, single `.db` file, gitignored. Anything (including a future Obsidian bridge) can read a SQLite file |
| ORM         | Drizzle (optional) or raw better-sqlite3 | Raw is fine at this size                                                                                         |
| Model       | GLM 5.2 via OpenAI-compatible endpoint   | Use `openai` npm client with custom `baseURL` — swapping models later is a one-line change                       |
| API surface | One route: `POST /api/plan`              | Everything else is server actions                                                                                |
| Styling     | Tailwind, default-ish                    | No design system work in v1                                                                                      |

### Environment

```
GLM_API_KEY=...
GLM_BASE_URL=https://open.bigmodel.cn/api/paas/v4   # or current endpoint
GLM_MODEL=glm-5.2
DB_PATH=./data/life.db
```

---

## 4. Data Model

Six tables. No migrations framework needed in v1 — a single `schema.sql` run on boot with `CREATE TABLE IF NOT EXISTS`.

```sql
-- Morning input
CREATE TABLE IF NOT EXISTS daily_entries (
  date TEXT PRIMARY KEY,            -- 'YYYY-MM-DD', local (Asia/Bangkok)
  task1 TEXT NOT NULL,
  task2 TEXT,
  task3 TEXT,
  health_action TEXT,
  build_action TEXT,
  avoiding TEXT,                    -- highest-value field in the system
  created_at TEXT DEFAULT (datetime('now'))
);

-- Habit definitions
CREATE TABLE IF NOT EXISTS habits (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'boolean',  -- 'boolean' | 'scale'
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- Habit logs. INTEGER value, not boolean:
-- boolean habits store 0/1, sleep quality stores 1–5. Same table, no schema change later.
CREATE TABLE IF NOT EXISTS habit_logs (
  date TEXT NOT NULL,
  habit_id INTEGER NOT NULL REFERENCES habits(id),
  value INTEGER NOT NULL,
  PRIMARY KEY (date, habit_id)
);

-- Projects
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',  -- 'active' | 'paused' | 'done'
  next_action TEXT,
  deadline TEXT,                          -- 'YYYY-MM-DD', nullable
  created_at TEXT DEFAULT (datetime('now'))
);

-- Generated plans. Stored so the dashboard re-renders from DB;
-- GLM is called ONLY on explicit generate/regenerate click.
CREATE TABLE IF NOT EXISTS daily_plans (
  date TEXT PRIMARY KEY,
  plan_json TEXT NOT NULL,
  model TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Evening close-out: what actually happened vs. the morning's top 3
CREATE TABLE IF NOT EXISTS closeouts (
  date TEXT PRIMARY KEY,
  task1_done INTEGER NOT NULL DEFAULT 0,
  task2_done INTEGER NOT NULL DEFAULT 0,
  task3_done INTEGER NOT NULL DEFAULT 0,
  note TEXT,                              -- optional one-liner
  created_at TEXT DEFAULT (datetime('now'))
);

-- Single-row, hand-edited markdown blob about the user
CREATE TABLE IF NOT EXISTS user_context (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  content TEXT NOT NULL DEFAULT ''
);
```

### Seed data

```sql
INSERT OR IGNORE INTO habits (name, kind, sort_order) VALUES
  ('Workout', 'boolean', 1),
  ('Deep work', 'boolean', 2),
  ('Content posted', 'boolean', 3),
  ('Wim Hof breathing', 'boolean', 4),
  ('Sleep quality', 'scale', 5),
  ('No wasted scrolling', 'boolean', 6);

INSERT OR IGNORE INTO user_context (id, content) VALUES (1, '');
```

### Notes

- **Dates are local Bangkok time**, computed server-side: `new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })` gives `YYYY-MM-DD`. Never use UTC date boundaries — a plan generated at 11 PM must belong to today.
- `avoiding` gets its own column (not buried in a notes field) because the last 7 entries are fed to the model. Recurring avoidance is the single most useful pattern it can surface.

---

## 5. Application Structure

```
/app
  /page.tsx                 -- Dashboard (the one page)
  /api/plan/route.ts        -- POST: generate plan
/lib
  /db.ts                    -- better-sqlite3 singleton + schema init
  /context.ts               -- buildContext() ← the heart of the system
  /glm.ts                   -- GLM client, generatePlan()
  /actions.ts               -- server actions (all writes)
/data
  life.db                   -- gitignored
```

### Server actions (all writes)

| Action            | Signature                                                            |
| ----------------- | -------------------------------------------------------------------- |
| `saveDailyEntry`  | `(date, {task1..3, health_action, build_action, avoiding})` — upsert |
| `logHabit`        | `(date, habitId, value)` — upsert                                    |
| `upsertProject`   | `({id?, name, status, next_action, deadline})`                       |
| `deleteProject`   | `(id)` — sets status 'done', no hard delete                          |
| `saveCloseout`    | `(date, {task1_done, task2_done, task3_done, note?})` — upsert       |
| `saveUserContext` | `(content)`                                                          |

### The one API route

`POST /api/plan` → runs `buildContext(today)` → calls GLM → validates JSON → upserts `daily_plans` → returns plan.

---

## 6. `buildContext(date)` — Full Specification

**Purpose:** Assemble everything the model needs into a single structured string. This function IS the product.

### Signature

```ts
async function buildContext(date: string): Promise<{
  context: string; // the assembled prompt block
  warnings: string[]; // missing-data notices, surfaced in UI
}>;
```

(`better-sqlite3` is synchronous; the async signature is just future-proofing.)

### Inputs gathered (all from SQLite)

| #   | Data                        | Query                                                        | Transformation                                   |
| --- | --------------------------- | ------------------------------------------------------------ | ------------------------------------------------ |
| 1   | User profile                | `user_context` row 1                                         | Verbatim                                         |
| 2   | Today's entry               | `daily_entries WHERE date = ?`                               | Verbatim fields                                  |
| 3   | Habit history               | `habit_logs` last 7 days joined to `habits`                  | **Pre-computed** rates + streaks, never raw rows |
| 4   | Avoidance log               | `daily_entries.avoiding`, last 7 days                        | Dated list                                       |
| 5   | Yesterday's plan vs. actual | `daily_plans` + `closeouts` + `daily_entries` for `date - 1` | Diff table                                       |
| 6   | Active projects             | `projects WHERE status = 'active'`                           | With computed `D-{n}` days to deadline           |

### Transformation rules

**Habits (rule: pre-compute, don't dump rows).** For each active habit over the trailing 7 days:

- Boolean: `done/logged` count, current streak, and — critically — the day the streak broke if within the window. Output like: `Workout: 5/7, streak broken Tuesday`
- Scale: 7-day average + today's value if logged. Output like: `Sleep quality: avg 3.4/5, last night 2/5`
- Unlogged days count as missing, not failed; report `5/6 logged` if one day has no row.

**Streak computation:** walk backward from `date - 1`; consecutive `value >= 1` days. If today is logged, include it.

**Avoidance log:** last 7 non-empty `avoiding` values with dates:

```
- 2026-06-29: cold outreach
- 2026-07-01: cold outreach
- 2026-07-03: recording the demo video
```

If the same item appears ≥2 times, do **not** annotate it — let the model find the pattern (it will; instructing it to notice patterns is in the system prompt).

**Yesterday's plan vs. actual (the accountability diff):**

```
Yesterday's stated top 3:
1. [✓] Finish schema + entry form
2. [✗] Record demo video
3. [✗] Post build-log thread
Yesterday's plan recommended: <top3 from daily_plans.plan_json>
Close-out note: "got pulled into VPS config again"
```

Degrade gracefully: if no close-out exists, state `No close-out recorded yesterday.` (that fact itself is signal). If no entry existed yesterday, say so.

**Projects:**

```
- Life Dashboard (gauntlet) — active — next: wire GLM call — deadline 2026-07-08 (D-3)
```

Overdue renders as `OVERDUE by {n} days`.

### Output format

```
## Profile
{user_context content, or "(no profile set)"}

## Today: {date} ({weekday})

### Stated goals
Top 3:
1. {task1}
2. {task2}
3. {task3}
Health action: {health_action}
Build action: {build_action}
Avoiding: {avoiding}

### Last 7 days
Habits:
- Workout: 5/7, streak broken Tuesday
- Deep work: 2/7, no current streak
- Sleep quality: avg 3.4/5, last night 2/5
...

Avoidance log:
- {date}: {avoiding}
...

### Yesterday: plan vs. actual
{diff block or graceful-degradation line}

### Active projects
- {name} — {status} — next: {next_action} — deadline {deadline} (D-{n})
```

### Warnings channel

`warnings[]` collects: no entry for today, no habits logged today, no close-out yesterday, empty user profile. The UI shows these as small notices next to the Generate button — and they are **also included in the context** so the model can call out logging gaps directly.

### Edge cases

| Case                            | Behavior                                                                                                   |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| No entry today                  | Context still builds; model is told "No goals entered today" — its plan should open by demanding the entry |
| Fresh install, no history       | All sections degrade to "(no data yet)"; plan will be generic for ~3 days, that's fine                     |
| All habits unlogged for 3+ days | Warning escalates: "Habit logging has stopped"                                                             |
| Regenerate same day             | Overwrite `daily_plans` row; keep only latest (no plan history in v1)                                      |

---

## 7. GLM Integration

### Client

```ts
import OpenAI from "openai";
const glm = new OpenAI({
  apiKey: process.env.GLM_API_KEY,
  baseURL: process.env.GLM_BASE_URL,
});
```

### System prompt

```
You are Leon's personal command center agent. Based on his profile, today's
goals, habit history, avoidance log, yesterday's plan-vs-actual diff, and
active project deadlines, produce a direct daily plan.

Rules:
- Be blunt. Prioritize shipping over perfection.
- If stated goals contradict recent behavior, say so specifically, citing the data.
- If the same item appears in the avoidance log more than once, lead with it.
- Recommend ordered time blocks (morning/afternoon/evening), never clock times —
  you do not have calendar access.
- One public proof-of-work action per day, always.
- Respond ONLY with valid JSON matching the schema. No markdown fences, no preamble.
```

### JSON output schema

```json
{
  "headline": "one-sentence blunt summary of the day",
  "top3": ["action 1", "action 2", "action 3"],
  "health_action": "...",
  "main_risk": "...",
  "cut_or_simplify": "...",
  "proof_of_work": "one public, shippable artifact for today",
  "blocks": [
    { "period": "morning", "focus": "..." },
    { "period": "afternoon", "focus": "..." },
    { "period": "evening", "focus": "..." }
  ],
  "callout": "the single most specific data-backed observation, or null"
}
```

### Call parameters & resilience

- `response_format: { type: 'json_object' }` if supported; regardless, **wrap parse in a retry**: strip ` ```json ` fences, attempt `JSON.parse`, on failure retry the call once with an appended "Your last response was not valid JSON" message, then surface an error.
- `temperature: 0.4` — you want consistency, not creativity.
- `max_tokens: 1000`.
- Store the validated JSON string in `daily_plans.plan_json` with the model name.

---

## 8. Dashboard (the one page)

Single route, four zones, top to bottom:

1. **Today** — daily entry form (upsert-on-save) + habit checkboxes/slider for today. If entry exists, form is pre-filled.
2. **Plan** — rendered from `daily_plans` if present (structured cards: headline, top 3, blocks, risk, proof-of-work, callout highlighted). "Generate plan" / "Regenerate" button + warnings. Never auto-calls GLM on page load.
3. **Projects** — table with inline add/edit. D-{n} badge, red when ≤ 3 days or overdue.
4. **Close-out** — today's top 3 as checkboxes + optional note. Also renders yesterday's close-out state if missing ("Yesterday was never closed out").

Plus a `/context` link (or modal): one textarea editing the `user_context` blob, save button. Nothing else.

---

## 9. Build Order

| Day  | Deliverable                                                            |
| ---- | ---------------------------------------------------------------------- |
| 1    | Schema + db.ts + daily entry form + habit checkboxes writing to SQLite |
| 2    | Projects CRUD + dashboard page reading everything + close-out UI       |
| 3    | `buildContext()` + GLM call + plan rendering + warnings                |
| 4–17 | **Use it daily. Build nothing.**                                       |

The two-week usage window is part of the spec, not an afterthought. Usage data decides which of the future threads (Obsidian sync, accountability pings, calendar integration) earns existence.

## 10. Success Criteria for v1

- Morning entry + habit log takes < 2 minutes
- Evening close-out takes < 30 seconds
- The generated plan references specific data at least once per day (`callout !== null` most days)
- You still use it on day 14

## 11. Future threads (parked, not planned)

Obsidian bridge (SQLite is readable by anything) · accountability pings via Telegram · Google Calendar / Weekly Scheduler merge · income/lead/client tracking · VPS deploy behind Tailscale. None of these are designed now.
