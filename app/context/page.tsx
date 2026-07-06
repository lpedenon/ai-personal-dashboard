import Link from "next/link";
import { db } from "@/lib/db";
import { saveUserContext } from "@/lib/actions";

export const dynamic = "force-dynamic";

export default async function ContextPage() {
  const row = db.prepare("SELECT content FROM user_context WHERE id = 1").get() as { content: string };

  async function submit(formData: FormData) {
    "use server";
    await saveUserContext(String(formData.get("content") ?? ""));
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-10">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Profile</h1>
        <Link href="/" className="text-sm underline">
          Back to dashboard
        </Link>
      </header>
      <form action={submit} className="flex flex-col gap-3">
        <textarea
          name="content"
          defaultValue={row.content}
          rows={20}
          className="rounded border border-black/10 p-3 font-mono text-sm dark:border-white/20 dark:bg-black"
        />
        <button
          type="submit"
          className="self-start rounded bg-black px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-black"
        >
          Save
        </button>
      </form>
    </div>
  );
}
