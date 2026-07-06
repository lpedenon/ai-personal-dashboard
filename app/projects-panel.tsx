import { upsertProject } from "@/lib/actions";
import { daysBetween, today } from "@/lib/dates";
import type { Project } from "@/lib/types";

function deadlineBadge(deadline: string | null) {
  if (!deadline) return null;
  const n = daysBetween(today(), deadline);
  const urgent = n <= 3;
  const label = n < 0 ? `OVERDUE ${-n}d` : `D-${n}`;
  return (
    <span
      className={`rounded px-2 py-0.5 text-xs font-medium ${
        urgent ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200" : "bg-black/5 dark:bg-white/10"
      }`}
    >
      {label}
    </span>
  );
}

export function ProjectsPanel({ projects }: { projects: Project[] }) {
  async function submitProject(formData: FormData) {
    "use server";
    const id = formData.get("id");
    await upsertProject({
      id: id ? Number(id) : undefined,
      name: String(formData.get("name") ?? ""),
      status: String(formData.get("status") ?? "active"),
      next_action: String(formData.get("next_action") ?? ""),
      deadline: String(formData.get("deadline") ?? "") || undefined,
    });
  }

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Projects</h2>

      <div className="flex flex-col gap-3">
        {projects.map((p) => (
          <form key={p.id} action={submitProject} className="flex flex-wrap items-center gap-2 rounded border border-black/10 p-3 text-sm dark:border-white/20">
            <input type="hidden" name="id" value={p.id} />
            <input name="name" defaultValue={p.name} className="rounded border border-black/10 px-2 py-1 dark:border-white/20 dark:bg-black" />
            <select name="status" defaultValue={p.status} className="rounded border border-black/10 px-2 py-1 dark:border-white/20 dark:bg-black">
              <option value="active">active</option>
              <option value="paused">paused</option>
              <option value="done">done</option>
            </select>
            <input
              name="next_action"
              defaultValue={p.next_action ?? ""}
              placeholder="next action"
              className="flex-1 rounded border border-black/10 px-2 py-1 dark:border-white/20 dark:bg-black"
            />
            <input
              type="date"
              name="deadline"
              defaultValue={p.deadline ?? ""}
              className="rounded border border-black/10 px-2 py-1 dark:border-white/20 dark:bg-black"
            />
            {deadlineBadge(p.deadline)}
            <button type="submit" className="rounded border border-black/20 px-3 py-1 dark:border-white/30">
              Save
            </button>
          </form>
        ))}
      </div>

      <form action={submitProject} className="flex flex-wrap items-center gap-2 rounded border border-dashed border-black/20 p-3 text-sm dark:border-white/30">
        <input name="name" placeholder="New project name" required className="rounded border border-black/10 px-2 py-1 dark:border-white/20 dark:bg-black" />
        <input name="next_action" placeholder="next action" className="flex-1 rounded border border-black/10 px-2 py-1 dark:border-white/20 dark:bg-black" />
        <input type="date" name="deadline" className="rounded border border-black/10 px-2 py-1 dark:border-white/20 dark:bg-black" />
        <button type="submit" className="rounded bg-black px-3 py-1 text-white dark:bg-white dark:text-black">
          Add
        </button>
      </form>
    </section>
  );
}
