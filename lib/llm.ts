import OpenAI from "openai";
import type { Plan } from "./types";

let llm: OpenAI | null = null;
function client(): OpenAI {
  llm ??= new OpenAI({ apiKey: process.env.LLM_API_KEY, baseURL: process.env.LLM_BASE_URL });
  return llm;
}

const MODEL = process.env.LLM_MODEL || "gpt-4o-mini";

const SYSTEM_PROMPT = `You are Leon's personal command center agent. Based on his profile, today's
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

Schema:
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
}`;

function stripFences(text: string): string {
  return text.trim().replace(/^```json\s*/i, "").replace(/^```\s*/, "").replace(/```\s*$/, "");
}

async function callGlm(messages: OpenAI.ChatCompletionMessageParam[]): Promise<string> {
  const res = await client().chat.completions.create({
    model: MODEL,
    messages,
    temperature: 0.4,
    max_tokens: 1000,
  });
  return res.choices[0]?.message?.content ?? "";
}

export async function generatePlan(context: string): Promise<Plan> {
  const messages: OpenAI.ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: context },
  ];

  const first = await callGlm(messages);
  try {
    return JSON.parse(stripFences(first)) as Plan;
  } catch {
    messages.push({ role: "assistant", content: first });
    messages.push({ role: "user", content: "Your last response was not valid JSON. Respond with ONLY the valid JSON object." });
    const second = await callGlm(messages);
    return JSON.parse(stripFences(second)) as Plan;
  }
}
