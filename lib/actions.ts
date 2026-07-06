"use server";

import { db } from "./db";
import { revalidatePath } from "next/cache";

export async function saveDailyEntry(
  date: string,
  fields: {
    task1: string;
    task2?: string;
    task3?: string;
    health_action?: string;
    build_action?: string;
    avoiding?: string;
  }
) {
  db.prepare(
    `INSERT INTO daily_entries (date, task1, task2, task3, health_action, build_action, avoiding)
     VALUES (@date, @task1, @task2, @task3, @health_action, @build_action, @avoiding)
     ON CONFLICT(date) DO UPDATE SET
       task1 = excluded.task1,
       task2 = excluded.task2,
       task3 = excluded.task3,
       health_action = excluded.health_action,
       build_action = excluded.build_action,
       avoiding = excluded.avoiding`
  ).run({
    date,
    task1: fields.task1,
    task2: fields.task2 ?? null,
    task3: fields.task3 ?? null,
    health_action: fields.health_action ?? null,
    build_action: fields.build_action ?? null,
    avoiding: fields.avoiding ?? null,
  });
  revalidatePath("/");
}

export async function logHabit(date: string, habitId: number, value: number) {
  db.prepare(
    `INSERT INTO habit_logs (date, habit_id, value) VALUES (?, ?, ?)
     ON CONFLICT(date, habit_id) DO UPDATE SET value = excluded.value`
  ).run(date, habitId, value);
  revalidatePath("/");
}

export async function upsertProject(project: {
  id?: number;
  name: string;
  status: string;
  next_action?: string;
  deadline?: string;
}) {
  if (project.id) {
    db.prepare(
      `UPDATE projects SET name = ?, status = ?, next_action = ?, deadline = ? WHERE id = ?`
    ).run(project.name, project.status, project.next_action ?? null, project.deadline ?? null, project.id);
  } else {
    db.prepare(
      `INSERT INTO projects (name, status, next_action, deadline) VALUES (?, ?, ?, ?)`
    ).run(project.name, project.status, project.next_action ?? null, project.deadline ?? null);
  }
  revalidatePath("/");
}

export async function deleteProject(id: number) {
  db.prepare(`UPDATE projects SET status = 'done' WHERE id = ?`).run(id);
  revalidatePath("/");
}

export async function saveCloseout(
  date: string,
  fields: { task1_done: boolean; task2_done: boolean; task3_done: boolean; note?: string }
) {
  db.prepare(
    `INSERT INTO closeouts (date, task1_done, task2_done, task3_done, note)
     VALUES (@date, @task1_done, @task2_done, @task3_done, @note)
     ON CONFLICT(date) DO UPDATE SET
       task1_done = excluded.task1_done,
       task2_done = excluded.task2_done,
       task3_done = excluded.task3_done,
       note = excluded.note`
  ).run({
    date,
    task1_done: fields.task1_done ? 1 : 0,
    task2_done: fields.task2_done ? 1 : 0,
    task3_done: fields.task3_done ? 1 : 0,
    note: fields.note ?? null,
  });
  revalidatePath("/");
}

export async function saveUserContext(content: string) {
  db.prepare(`UPDATE user_context SET content = ? WHERE id = 1`).run(content);
  revalidatePath("/");
  revalidatePath("/context");
}
