import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col items-center justify-center p-8">
      <section className="w-full rounded-3xl border border-indigo-100 bg-white/90 p-8 shadow-xl">
        <h1 className="text-3xl font-bold text-ink">Module 1: Realtime Collaborative Canvas</h1>
        <p className="mt-3 text-base text-indigo-700">
          Start one browser as a student and another browser as a teacher.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <Link
            href="/student"
            className="rounded-2xl border border-calm/40 bg-calm/10 px-6 py-5 text-lg font-semibold text-calm transition hover:bg-calm/20"
          >
            Open Student View
          </Link>
          <Link
            href="/teacher"
            className="rounded-2xl border border-accent/40 bg-accent/10 px-6 py-5 text-lg font-semibold text-accent transition hover:bg-accent/20"
          >
            Open Madam View
          </Link>
        </div>

        <p className="mt-6 text-sm text-indigo-600">
          Tip: open <code>/student?studentId=Kid-01</code> in multiple tabs to test collaborative editing.
        </p>
      </section>
    </main>
  );
}
