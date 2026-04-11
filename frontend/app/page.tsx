import Link from "next/link";

export default function Landing() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto flex max-w-3xl flex-col items-start gap-6 px-6 py-24">
        <h1 className="text-4xl font-semibold tracking-tight">Prelegal</h1>
        <p className="text-lg text-slate-700">
          Generate a Mutual Non-Disclosure Agreement from a simple form and
          download it as a PDF.
        </p>
        <div className="flex gap-3">
          <Link
            href="/creator"
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-slate-800"
          >
            Open MNDA Creator
          </Link>
          <Link
            href="/login"
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-100"
          >
            Sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
