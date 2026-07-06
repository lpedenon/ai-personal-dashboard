export interface Habit {
  id: number;
  name: string;
  kind: string;
  active: number;
  sort_order: number;
}

export interface HabitLog {
  date: string;
  habit_id: number;
  value: number;
}

export interface DailyEntry {
  date: string;
  task1: string;
  task2: string | null;
  task3: string | null;
  health_action: string | null;
  build_action: string | null;
  avoiding: string | null;
}

export interface DailyPlan {
  date: string;
  plan_json: string;
  model: string;
}

export interface Closeout {
  date: string;
  task1_done: number;
  task2_done: number;
  task3_done: number;
  note: string | null;
}

export interface Project {
  id: number;
  name: string;
  status: string;
  next_action: string | null;
  deadline: string | null;
}

export interface Plan {
  headline: string;
  top3: string[];
  health_action: string;
  main_risk: string;
  cut_or_simplify: string;
  proof_of_work: string;
  blocks: { period: string; focus: string }[];
  callout: string | null;
}
