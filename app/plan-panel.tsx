import { GeneratePlanButton } from "./generate-plan-button";
import type { Plan } from "@/lib/types";

export function PlanPanel({ plan, warnings }: { plan: Plan | null; warnings: string[] }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Plan</h2>

      {warnings.length > 0 && (
        <ul className="flex flex-col gap-1 rounded border border-amber-400/50 bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          {warnings.map((w) => (
            <li key={w}>⚠ {w}</li>
          ))}
        </ul>
      )}

      <GeneratePlanButton hasPlan={plan !== null} />

      {plan && (
        <div className="flex flex-col gap-3 rounded border border-black/10 p-4 dark:border-white/20">
          <p className="text-base font-semibold">{plan.headline}</p>

          <div>
            <p className="text-sm font-medium">Top 3</p>
            <ol className="list-decimal pl-5 text-sm">
              {plan.top3.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ol>
          </div>

          <p className="text-sm">
            <span className="font-medium">Health: </span>
            {plan.health_action}
          </p>

          <div className="grid grid-cols-3 gap-3 text-sm">
            {plan.blocks.map((b) => (
              <div key={b.period}>
                <p className="font-medium capitalize">{b.period}</p>
                <p>{b.focus}</p>
              </div>
            ))}
          </div>

          <p className="text-sm">
            <span className="font-medium">Main risk: </span>
            {plan.main_risk}
          </p>
          <p className="text-sm">
            <span className="font-medium">Cut/simplify: </span>
            {plan.cut_or_simplify}
          </p>
          <p className="text-sm">
            <span className="font-medium">Proof of work: </span>
            {plan.proof_of_work}
          </p>

          {plan.callout && (
            <p className="rounded bg-black/5 p-3 text-sm font-medium dark:bg-white/10">{plan.callout}</p>
          )}
        </div>
      )}
    </section>
  );
}
