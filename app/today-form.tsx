import { saveDailyEntry, logHabit } from "@/lib/actions";
import type { DailyEntry, Habit } from "@/lib/types";

function field(label: string, name: string, value: string | null | undefined, required = false) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">{label}</span>
      <input
        name={name}
        defaultValue={value ?? ""}
        required={required}
        className="rounded border border-black/10 px-3 py-2 dark:border-white/20 dark:bg-black"
      />
    </label>
  );
}

export function TodayForm({
  date,
  entry,
  habits,
  todayLogs,
}: {
  date: string;
  entry: DailyEntry | undefined;
  habits: Habit[];
  todayLogs: Map<number, number>;
}) {
  async function submitEntry(formData: FormData) {
    "use server";
    await saveDailyEntry(date, {
      task1: String(formData.get("task1") ?? ""),
      task2: String(formData.get("task2") ?? ""),
      task3: String(formData.get("task3") ?? ""),
      health_action: String(formData.get("health_action") ?? ""),
      build_action: String(formData.get("build_action") ?? ""),
      avoiding: String(formData.get("avoiding") ?? ""),
    });
  }

  async function submitHabits(formData: FormData) {
    "use server";
    for (const habit of habits) {
      if (habit.kind === "scale") {
        const raw = formData.get(`habit_${habit.id}`);
        if (raw !== null && raw !== "") await logHabit(date, habit.id, Number(raw));
      } else {
        const checked = formData.get(`habit_${habit.id}`) === "on";
        await logHabit(date, habit.id, checked ? 1 : 0);
      }
    }
  }

  return (
    <section className="flex flex-col gap-6">
      <h2 className="text-lg font-semibold">Today</h2>

      <form action={submitEntry} className="flex flex-col gap-3">
        {field("Top task 1", "task1", entry?.task1, true)}
        {field("Top task 2", "task2", entry?.task2)}
        {field("Top task 3", "task3", entry?.task3)}
        {field("Health action", "health_action", entry?.health_action)}
        {field("Build/business action", "build_action", entry?.build_action)}
        {field("What are you avoiding?", "avoiding", entry?.avoiding)}
        <button
          type="submit"
          className="self-start rounded bg-black px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-black"
        >
          Save entry
        </button>
      </form>

      <form action={submitHabits} className="flex flex-col gap-2">
        {habits.map((h) => {
          const value = todayLogs.get(h.id);
          if (h.kind === "scale") {
            return (
              <label key={h.id} className="flex items-center gap-3 text-sm">
                <span className="w-40">{h.name}</span>
                <input
                  type="number"
                  name={`habit_${h.id}`}
                  min={1}
                  max={5}
                  defaultValue={value ?? ""}
                  className="w-16 rounded border border-black/10 px-2 py-1 dark:border-white/20 dark:bg-black"
                />
              </label>
            );
          }
          return (
            <label key={h.id} className="flex items-center gap-3 text-sm">
              <input type="checkbox" name={`habit_${h.id}`} defaultChecked={value === 1} />
              {h.name}
            </label>
          );
        })}
        <button
          type="submit"
          className="self-start rounded border border-black/20 px-4 py-2 text-sm font-medium dark:border-white/30"
        >
          Save habits
        </button>
      </form>
    </section>
  );
}
