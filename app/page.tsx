import Link from "next/link";
import { db } from "@/lib/db";
import { buildContext } from "@/lib/context";
import { today, daysAgo } from "@/lib/dates";
import { TodayForm } from "./today-form";
import { PlanPanel } from "./plan-panel";
import { ProjectsPanel } from "./projects-panel";
import { CloseoutPanel } from "./closeout-panel";
import type { DailyEntry, Habit, HabitLog, DailyPlan, Closeout, Project, Plan } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const date = today();
  const yesterday = daysAgo(date, 1);

  const entry = db.prepare("SELECT * FROM daily_entries WHERE date = ?").get(date) as DailyEntry | undefined;
  const habits = db.prepare("SELECT * FROM habits WHERE active = 1 ORDER BY sort_order").all() as Habit[];
  const todayHabitLogs = db.prepare("SELECT * FROM habit_logs WHERE date = ?").all(date) as HabitLog[];
  const todayLogs = new Map(todayHabitLogs.map((l) => [l.habit_id, l.value]));

  const planRow = db.prepare("SELECT * FROM daily_plans WHERE date = ?").get(date) as DailyPlan | undefined;
  const plan = planRow ? (JSON.parse(planRow.plan_json) as Plan) : null;

  const projects = db
    .prepare("SELECT * FROM projects WHERE status != 'done' ORDER BY deadline IS NULL, deadline")
    .all() as Project[];

  const closeout = db.prepare("SELECT * FROM closeouts WHERE date = ?").get(date) as Closeout | undefined;
  const yesterdayCloseout = db.prepare("SELECT * FROM closeouts WHERE date = ?").get(yesterday) as Closeout | undefined;
  const yesterdayEntry = db.prepare("SELECT * FROM daily_entries WHERE date = ?").get(yesterday) as DailyEntry | undefined;
  const yesterdayClosedOut = !yesterdayEntry || !!yesterdayCloseout;

  const { warnings } = await buildContext(date);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-10 px-6 py-10">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Command Center — {date}</h1>
        <Link href="/context" className="text-sm underline">
          Edit profile
        </Link>
      </header>

      <TodayForm date={date} entry={entry} habits={habits} todayLogs={todayLogs} />
      <PlanPanel plan={plan} warnings={warnings} />
      <ProjectsPanel projects={projects} />
      <CloseoutPanel date={date} entry={entry} closeout={closeout} yesterdayClosedOut={yesterdayClosedOut} />
    </div>
  );
}
