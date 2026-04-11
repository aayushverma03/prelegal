"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, type ChatMessage, type ChatState } from "@/lib/api";
import type { MndaInput } from "@/lib/mnda-template";
import { downloadMndaPdf } from "@/lib/pdf";

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function downloadFilename(input: MndaInput): string {
  const slug =
    slugify([input.party1.company, input.party2.company].filter(Boolean).join("-")) ||
    "mutual-nda";
  return `${slug}-mnda.pdf`;
}

export default function CreatorPage() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [state, setState] = useState<ChatState | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      try {
        const me = await api.me();
        setEmail(me.email);
        const initial = await api.chatState();
        setState(initial);
      } catch {
        router.replace("/login");
      }
    })();
  }, [router]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [state?.messages.length]);

  const send = async () => {
    const content = draft.trim();
    if (!content || sending) return;
    setSending(true);
    setError(null);
    setState((s) =>
      s ? { ...s, messages: [...s.messages, { role: "user", content }] } : s,
    );
    setDraft("");
    try {
      const next = await api.chatSend(content);
      setState(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
      setState((s) => (s ? { ...s, messages: s.messages.slice(0, -1) } : s));
      setDraft(content);
    } finally {
      setSending(false);
    }
  };

  const reset = async () => {
    if (!confirm("Start a new conversation? This clears the current draft.")) return;
    setSending(true);
    setError(null);
    try {
      const next = await api.chatReset();
      setState(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setSending(false);
    }
  };

  const download = () => {
    if (!state) return;
    downloadMndaPdf(state.sections, downloadFilename(state.input));
  };

  const logout = async () => {
    await api.logout();
    router.replace("/login");
  };

  if (!email || !state) {
    return <main className="p-8 text-sm text-slate-600">Loading...</main>;
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              Prelegal · Mutual NDA Creator
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Chat with the assistant to fill in your Mutual NDA.
            </p>
          </div>
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <span className="hidden sm:inline">{email}</span>
            <button
              onClick={reset}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-slate-800 hover:bg-slate-100"
            >
              Start over
            </button>
            <button
              onClick={logout}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-slate-800 hover:bg-slate-100"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 px-6 py-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section
          aria-label="Chat"
          className="flex h-[calc(100vh-10rem)] flex-col rounded-xl border border-slate-200 bg-white shadow-sm"
        >
          <div
            ref={scrollRef}
            className="flex-1 space-y-4 overflow-y-auto px-5 py-5 text-sm"
          >
            {state.messages.map((m, i) => (
              <MessageBubble key={i} message={m} />
            ))}
            {sending && (
              <div className="text-xs italic text-slate-400">Assistant is typing...</div>
            )}
            {error && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}
          </div>
          <form
            className="border-t border-slate-200 p-3"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <div className="flex items-end gap-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send();
                  }
                }}
                rows={2}
                disabled={sending}
                placeholder="Type a message..."
                className="min-h-[44px] flex-1 resize-none rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500 disabled:bg-slate-50"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="rounded-md bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
              >
                Send
              </button>
            </div>
          </form>
        </section>

        <section
          aria-label="MNDA preview"
          className="relative h-[calc(100vh-10rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
        >
          {state.is_complete && (
            <button
              onClick={download}
              className="absolute right-4 top-4 z-10 inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white shadow-md transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:ring-offset-2"
            >
              <svg
                aria-hidden
                viewBox="0 0 20 20"
                fill="currentColor"
                className="h-3.5 w-3.5"
              >
                <path d="M10 3a.75.75 0 0 1 .75.75v7.69l2.22-2.22a.75.75 0 1 1 1.06 1.06l-3.5 3.5a.75.75 0 0 1-1.06 0l-3.5-3.5a.75.75 0 1 1 1.06-1.06l2.22 2.22V3.75A.75.75 0 0 1 10 3Z" />
                <path d="M3.75 14.5a.75.75 0 0 1 .75.75V17h11v-1.75a.75.75 0 0 1 1.5 0v2.5a.75.75 0 0 1-.75.75H3.75a.75.75 0 0 1-.75-.75v-2.5a.75.75 0 0 1 .75-.75Z" />
              </svg>
              Download PDF
            </button>
          )}
          <div className="h-full overflow-y-auto px-8 py-8 pr-6 text-sm leading-relaxed">
            {state.sections.map((section, idx) => (
              <div key={section.heading} className={idx === 0 ? "" : "mt-5"}>
                <h2
                  className={
                    idx === 0
                      ? "text-xl font-semibold text-slate-900"
                      : "text-base font-semibold text-slate-900"
                  }
                >
                  {section.heading}
                </h2>
                {section.body.map((p, i) => (
                  <p key={i} className="mt-2 whitespace-pre-wrap text-slate-700">
                    {p}
                  </p>
                ))}
              </div>
            ))}
          </div>
        </section>
      </div>

      <footer className="mx-auto max-w-6xl px-6 pb-6 text-xs text-slate-500">
        Based on the Common Paper Mutual NDA Version 1.0, licensed under{" "}
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          className="underline hover:text-slate-700"
          rel="noopener noreferrer"
          target="_blank"
        >
          CC BY 4.0
        </a>
        . Not legal advice.
      </footer>
    </main>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 ${
          isUser ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-900"
        }`}
      >
        {message.content}
      </div>
    </div>
  );
}
