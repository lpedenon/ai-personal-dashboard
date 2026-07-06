# Life Dashboard

A personal daily-planning dashboard: track habits, projects, and daily
top-3s, with an optional LLM-generated daily plan.

## Setup

```bash
npm install
cp .env.local.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). A local SQLite file is
created automatically at `./data/life.db` on first run — no database setup
needed.

## Optional: AI daily plan

The "generate plan" feature calls an LLM through the OpenAI SDK, so any
OpenAI-compatible provider works — set these in `.env.local`:

```
LLM_API_KEY=your-key-here
LLM_BASE_URL=       # blank = OpenAI itself
LLM_MODEL=gpt-4o-mini
```

To use a different provider, just point `LLM_BASE_URL` at it — e.g. GLM
(`https://open.bigmodel.cn/api/paas/v4`), DeepSeek, Groq, OpenRouter, or a
local Ollama server — and set `LLM_MODEL`/`LLM_API_KEY` accordingly.

Without a key, everything else (habits, daily entries, projects) still
works — only plan generation will fail.

## Notes

- Each clone/run gets its own local `life.db` — nobody shares data.
- `data/*.db*` and `.env*` are gitignored, so your data and keys never get
  committed.
