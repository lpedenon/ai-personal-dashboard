import { saveCloseout } from "@/lib/actions";
import type { DailyEntry, Closeout } from "@/lib/types";

export function CloseoutPanel({
  date,
  entry,
  closeout,
  yesterdayClosedOut,
}: {
  date: string;
  entry: DailyEntry | undefined;
  closeout: Closeout | undefined;
  yesterdayClosedOut: boolean;
}) {
  async function submit(formData: FormData) {
    "use server";
    await saveCloseout(date, {
      task1_done: formData.get("task1_done") === "on",
      task2_done: formData.get("task2_done") === "on",
      task3_done: formData.get("task3_done") === "on",
      note: String(formData.get("note") ?? ""),
    });
  }

  const tasks = [entry?.task1, entry?.task2, entry?.task3];

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Close-out</h2>

      {!yesterdayClosedOut && (
        <p className="text-sm text-amber-700 dark:text-amber-300">Yesterday was never closed out.</p>
      )}

      {!entry ? (
        <p className="text-sm text-black/60 dark:text-white/60">Enter today&apos;s goals first.</p>
      ) : (
        <form action={submit} className="flex flex-col gap-2">
          {tasks.map((t, i) =>
            t ? (
              <label key={i} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name={`task${i + 1}_done`}
                  defaultChecked={
                    i === 0 ? closeout?.task1_done === 1 : i === 1 ? closeout?.task2_done === 1 : closeout?.task3_done === 1
                  }
                />
                {t}
              </label>
            ) : null
          )}
          <input
            name="note"
            defaultValue={closeout?.note ?? ""}
            placeholder="optional note"
            className="rounded border border-black/10 px-3 py-2 text-sm dark:border-white/20 dark:bg-black"
          />
          <button
            type="submit"
            className="self-start rounded bg-black px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-black"
          >
            Save close-out
          </button>
        </form>
      )}
    </section>
  );
}
