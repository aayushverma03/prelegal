"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

type Mode = "login" | "signup";

const INPUT_CLASS =
  "mt-1.5 w-full rounded-md border border-ink-900/15 bg-white px-3 py-2.5 text-sm text-ink-900 shadow-sm placeholder:text-ink-400 transition focus:border-ink-900/40 focus:outline-none focus:ring-2 focus:ring-ink-900/10";

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const params = useSearchParams();
  const rawNext = params.get("next") ?? "/creator";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/creator";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const title = mode === "login" ? "Sign in" : "Create account";
  const lede =
    mode === "login"
      ? "Welcome back to LexDraft."
      : "Start drafting with LexDraft.";
  const alt = mode === "login"
    ? { label: "Create an account", href: "/signup" }
    : { label: "Already have an account? Sign in", href: "/login" };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "login") await api.login(email, password);
      else await api.signup(email, password);
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-bone-50 text-ink-900">
      <div className="mx-auto flex min-h-screen max-w-md flex-col px-6 py-10">
        <Link
          href="/"
          className="font-serif text-xl font-semibold tracking-tight text-ink-900"
        >
          LexDraft
        </Link>
        <div className="flex flex-1 flex-col justify-center">
          <h1 className="font-serif text-3xl font-semibold tracking-tight">
            {title}
          </h1>
          <p className="mt-2 text-sm text-ink-600">{lede}</p>
          <form
            onSubmit={submit}
            className="mt-8 space-y-5 rounded-xl border border-ink-900/10 bg-white p-6 shadow-[0_1px_0_0_rgba(14,21,36,0.04)]"
          >
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-ink-800"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-ink-800"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                minLength={8}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            {error && (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-md bg-ink-900 px-4 py-2.5 text-sm font-medium text-bone-50 shadow-sm transition hover:bg-ink-800 disabled:opacity-60"
            >
              {busy ? "Working..." : title}
            </button>
            <button
              type="button"
              disabled
              title="Google sign-in coming soon"
              className="w-full rounded-md border border-ink-900/10 bg-white px-4 py-2.5 text-sm font-medium text-ink-400"
            >
              Continue with Google (coming soon)
            </button>
          </form>
          <div className="mt-5 text-sm">
            <Link
              href={alt.href}
              className="text-ink-600 underline decoration-ink-900/25 underline-offset-4 transition hover:text-ink-900 hover:decoration-ink-900/60"
            >
              {alt.label}
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
