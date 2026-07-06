import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { buildContext } from "@/lib/context";
import { generatePlan } from "@/lib/llm";
import { today } from "@/lib/dates";

export async function POST() {
  const date = today();
  const { context } = await buildContext(date);

  let plan;
  try {
    plan = await generatePlan(context);
  } catch (err) {
    return NextResponse.json({ error: "Failed to generate plan: " + (err as Error).message }, { status: 502 });
  }

  const planJson = JSON.stringify(plan);
  db.prepare(
    `INSERT INTO daily_plans (date, plan_json, model) VALUES (?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET plan_json = excluded.plan_json, model = excluded.model, created_at = datetime('now')`
  ).run(date, planJson, process.env.LLM_MODEL || "gpt-4o-mini");

  return NextResponse.json(plan);
}
