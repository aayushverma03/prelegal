import Link from "next/link";

export default function Landing() {
  return (
    <main className="min-h-screen bg-bone-50 text-ink-900">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Link
          href="/"
          className="font-serif text-2xl font-semibold tracking-tight text-ink-900"
        >
          LexDraft
        </Link>
        <nav className="flex items-center gap-5 text-sm">
          <Link
            href="/login"
            className="text-ink-600 transition hover:text-ink-900"
          >
            Sign in
          </Link>
          <Link
            href="/signup"
            className="rounded-md bg-ink-900 px-4 py-2 font-medium text-bone-50 shadow-sm transition hover:bg-ink-800"
          >
            Get started
          </Link>
        </nav>
      </header>

      <section className="mx-auto max-w-6xl px-6 pt-20 pb-24">
        <span className="inline-block text-xs font-medium uppercase tracking-[0.22em] text-brass-700">
          AI legal drafting
        </span>
        <h1 className="mt-5 max-w-3xl font-serif text-5xl font-semibold leading-[1.05] tracking-tight md:text-6xl">
          Draft sharp legal documents by chatting with an AI.
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-600">
          LexDraft turns a conversation into a production-ready NDA, offer
          letter, DPA, and more — polished, attributable, and yours to
          download.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            href="/signup"
            className="inline-flex items-center rounded-md bg-ink-900 px-5 py-3 text-sm font-medium text-bone-50 shadow-sm transition hover:bg-ink-800"
          >
            Start drafting
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center rounded-md border border-ink-900/15 bg-white px-5 py-3 text-sm font-medium text-ink-900 transition hover:border-ink-900/30"
          >
            Sign in
          </Link>
        </div>

        <div className="mt-20 grid grid-cols-1 gap-5 md:grid-cols-3">
          <FeatureCard
            label="Six templates"
            body="NDAs, offer letters, DPAs, cloud service agreements, design-partner agreements, AI addenda."
          />
          <FeatureCard
            label="Chat-first"
            body="Describe what you need. The assistant picks the right template and fills every field through conversation."
          />
          <FeatureCard
            label="Open-source sources"
            body="Built on Common Paper (CC BY 4.0) and Open Agreements (MIT). Attribution preserved in every export."
          />
        </div>
      </section>

      <footer className="mx-auto max-w-6xl border-t border-ink-900/10 px-6 py-8 text-xs text-ink-400">
        LexDraft is not a law firm and does not provide legal advice.
      </footer>
    </main>
  );
}

function FeatureCard({ label, body }: { label: string; body: string }) {
  return (
    <div className="rounded-xl border border-ink-900/10 bg-white p-6 shadow-[0_1px_0_0_rgba(14,21,36,0.04)]">
      <div className="font-serif text-xl font-semibold text-ink-900">
        {label}
      </div>
      <p className="mt-2 text-sm leading-relaxed text-ink-600">{body}</p>
    </div>
  );
}
