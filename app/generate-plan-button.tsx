"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function GeneratePlanButton({ hasPlan }: { hasPlan: boolean }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function handleClick() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/plan", { method: "POST" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to generate plan");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        onClick={handleClick}
        disabled={loading}
        className="rounded bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
      >
        {loading ? "Generating..." : hasPlan ? "Regenerate plan" : "Generate plan"}
      </button>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
