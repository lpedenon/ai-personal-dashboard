import { db } from "./db";
import { daysAgo, daysBetween, weekday } from "./dates";
import type { Habit, HabitLog, DailyEntry, DailyPlan, Closeout, Project } from "./types";

function habitLine(habit: Habit, logs: Map<string, number>, date: string): string {
  const windowDates: string[] = [];
  for (let i = 6; i >= 0; i--) windowDates.push(daysAgo(date, i));

  const loggedDates = windowDates.filter((d) => logs.has(d));
  const loggedTotal = loggedDates.length;

  if (habit.kind === "scale") {
    if (loggedTotal === 0) return `${habit.name}: no data logged`;
    const avg = loggedDates.reduce((sum, d) => sum + logs.get(d)!, 0) / loggedTotal;
    const todayValue = logs.get(date);
    const suffix = todayValue !== undefined ? `, last logged ${todayValue}` : ", not logged today";
    return `${habit.name}: avg ${avg.toFixed(1)}${suffix}`;
  }

  const doneCount = loggedDates.filter((d) => logs.get(d)! >= 1).length;
  const fraction = loggedTotal === 7 ? `${doneCount}/7` : `${doneCount}/${loggedTotal} logged`;

  let streak = 0;
  let brokenDate: string | null = null;
  let cursor = date;
  if (logs.has(date) && logs.get(date)! >= 1) {
    streak = 1;
    cursor = daysAgo(date, 1);
  } else {
    cursor = daysAgo(date, 1);
  }
  const windowStart = windowDates[0];
  while (daysBetween(windowStart, cursor) >= 0) {
    if (logs.has(cursor) && logs.get(cursor)! >= 1) {
      streak++;
      cursor = daysAgo(cursor, 1);
    } else {
      brokenDate = cursor;
      break;
    }
  }

  if (streak > 0 && brokenDate) return `${habit.name}: ${fraction}, streak broken ${weekday(brokenDate)}`;
  if (streak > 0) return `${habit.name}: ${fraction}, current streak ${streak}`;
  return `${habit.name}: ${fraction}, no current streak`;
}

function projectLine(p: Project, date: string): string {
  let deadlinePart = "no deadline";
  if (p.deadline) {
    const n = daysBetween(date, p.deadline);
    deadlinePart = n < 0 ? `deadline ${p.deadline} (OVERDUE by ${-n} days)` : `deadline ${p.deadline} (D-${n})`;
  }
  return `- ${p.name} — ${p.status} — next: ${p.next_action ?? "(none set)"} — ${deadlinePart}`;
}

export async function buildContext(date: string): Promise<{ context: string; warnings: string[] }> {
  const warnings: string[] = [];

  const userContext = db.prepare("SELECT content FROM user_context WHERE id = 1").get() as { content: string };
  if (!userContext.content.trim()) warnings.push("User profile is empty.");

  const entry = db.prepare("SELECT * FROM daily_entries WHERE date = ?").get(date) as DailyEntry | undefined;
  if (!entry) warnings.push("No goals entered today.");

  const habits = db.prepare("SELECT id, name, kind FROM habits WHERE active = 1 ORDER BY sort_order").all() as Habit[];
  const windowStart = daysAgo(date, 6);
  const logs = db
    .prepare("SELECT date, habit_id, value FROM habit_logs WHERE date >= ? AND date <= ?")
    .all(windowStart, date) as HabitLog[];

  const logsByHabit = new Map<number, Map<string, number>>();
  for (const h of habits) logsByHabit.set(h.id, new Map());
  for (const l of logs) logsByHabit.get(l.habit_id)?.set(l.date, l.value);

  const habitLines = habits.map((h) => habitLine(h, logsByHabit.get(h.id)!, date));

  const todayLogged = habits.some((h) => logsByHabit.get(h.id)!.has(date));
  if (!todayLogged) warnings.push("No habits logged today.");

  const recentDays = [date, daysAgo(date, 1), daysAgo(date, 2)];
  const anyRecentLogs = recentDays.some((d) => habits.some((h) => logsByHabit.get(h.id)!.has(d)));
  if (!anyRecentLogs) warnings.push("Habit logging has stopped.");

  const avoidanceRows = db
    .prepare("SELECT date, avoiding FROM daily_entries WHERE date >= ? AND date <= ? AND avoiding IS NOT NULL AND avoiding != '' ORDER BY date")
    .all(windowStart, date) as { date: string; avoiding: string }[];
  const avoidanceLines = avoidanceRows.map((r) => `- ${r.date}: ${r.avoiding}`);

  const yesterday = daysAgo(date, 1);
  const yEntry = db.prepare("SELECT * FROM daily_entries WHERE date = ?").get(yesterday) as DailyEntry | undefined;
  const yPlan = db.prepare("SELECT * FROM daily_plans WHERE date = ?").get(yesterday) as DailyPlan | undefined;
  const yCloseout = db.prepare("SELECT * FROM closeouts WHERE date = ?").get(yesterday) as Closeout | undefined;

  let yesterdayBlock: string;
  if (!yEntry) {
    yesterdayBlock = "No entry recorded yesterday.";
  } else {
    const tasks = [yEntry.task1, yEntry.task2, yEntry.task3].filter(Boolean);
    const doneFlags = [yCloseout?.task1_done, yCloseout?.task2_done, yCloseout?.task3_done];
    const lines = ["Yesterday's stated top 3:"];
    tasks.forEach((t, i) => lines.push(`${i + 1}. [${doneFlags[i] ? "✓" : "✗"}] ${t}`));
    if (yPlan) {
      const plan = JSON.parse(yPlan.plan_json) as { top3?: string[] };
      if (plan.top3) lines.push(`Yesterday's plan recommended: ${plan.top3.join(", ")}`);
    }
    if (!yCloseout) {
      lines.push("No close-out recorded yesterday.");
    } else if (yCloseout.note) {
      lines.push(`Close-out note: "${yCloseout.note}"`);
    }
    yesterdayBlock = lines.join("\n");
  }
  if (!yCloseout && yEntry) warnings.push("No close-out recorded yesterday.");

  const projects = db.prepare("SELECT * FROM projects WHERE status = 'active'").all() as Project[];
  const projectLines = projects.map((p) => projectLine(p, date));

  const context = `## Profile
${userContext.content.trim() || "(no profile set)"}

## Today: ${date} (${weekday(date)})

### Stated goals
${
  entry
    ? `Top 3:
1. ${entry.task1}
2. ${entry.task2 ?? "(none)"}
3. ${entry.task3 ?? "(none)"}
Health action: ${entry.health_action ?? "(none)"}
Build action: ${entry.build_action ?? "(none)"}
Avoiding: ${entry.avoiding ?? "(none)"}`
    : "No goals entered today."
}

### Last 7 days
Habits:
${habitLines.length ? habitLines.map((l) => `- ${l}`).join("\n") : "(no habits configured)"}

Avoidance log:
${avoidanceLines.length ? avoidanceLines.join("\n") : "(none logged)"}

### Yesterday: plan vs. actual
${yesterdayBlock}

### Active projects
${projectLines.length ? projectLines.join("\n") : "(no active projects)"}`;

  return { context, warnings };
}
