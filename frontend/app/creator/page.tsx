"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  type ChatMessage,
  type ChatState,
  type DraftSummary,
  type FieldSpec,
  type Section,
} from "@/lib/api";
import { downloadDocumentPdf } from "@/lib/pdf";

export default function CreatorPage() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [state, setState] = useState<ChatState | null>(null);
  const [drafts, setDrafts] = useState<DraftSummary[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const prevDisabledRef = useRef(false);

  const refreshDrafts = useCallback(async () => {
    try {
      const list = await api.listDrafts();
      setDrafts(list);
    } catch {
      // drafts list is auxiliary; silently ignore
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [me, initial] = await Promise.all([api.me(), api.chatState()]);
        setEmail(me.email);
        setState(initial);
        await refreshDrafts();
      } catch {
        router.replace("/login");
      }
    })();
  }, [router, refreshDrafts]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [state?.messages.length]);

  useEffect(() => {
    const disabled = sending || busy;
    if (prevDisabledRef.current && !disabled) {
      textareaRef.current?.focus();
    }
    prevDisabledRef.current = disabled;
  }, [sending, busy]);

  const send = async () => {
    const content = draft.trim();
    if (!content || sending) return;
    setSending(true);
    setError(null);
    const previous = state;
    setState((s) =>
      s ? { ...s, messages: [...s.messages, { role: "user", content }] } : s,
    );
    setDraft("");
    try {
      const next = await api.chatSend(content);
      setState(next);
      await refreshDrafts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
      if (previous) setState(previous);
      setDraft(content);
    } finally {
      setSending(false);
    }
  };

  const resetActive = async () => {
    if (!confirm("Start over on this draft? This clears the conversation and fields.")) return;
    setBusy(true);
    setError(null);
    try {
      const next = await api.chatReset();
      setState(next);
      await refreshDrafts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setBusy(false);
    }
  };

  const newDraft = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await api.createDraft();
      setState(next);
      await refreshDrafts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create draft");
    } finally {
      setBusy(false);
    }
  };

  const selectDraft = async (id: number) => {
    if (state?.draft_id === id) return;
    setBusy(true);
    setError(null);
    try {
      const next = await api.activateDraft(id);
      setState(next);
      await refreshDrafts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to switch draft");
    } finally {
      setBusy(false);
    }
  };

  const startRename = (d: DraftSummary) => {
    setRenamingId(d.id);
    setRenameTitle(d.title);
  };

  const cancelRename = () => {
    setRenamingId(null);
    setRenameTitle("");
  };

  const commitRename = async () => {
    if (renamingId === null) return;
    const id = renamingId;
    const trimmed = renameTitle.trim();
    if (!trimmed) {
      cancelRename();
      return;
    }
    try {
      await api.renameDraft(id, trimmed);
      if (state?.draft_id === id) {
        setState({ ...state, title: trimmed });
      }
      await refreshDrafts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rename failed");
    } finally {
      cancelRename();
    }
  };

  const removeDraft = async (id: number) => {
    if (!confirm("Delete this draft? This cannot be undone.")) return;
    setBusy(true);
    setError(null);
    try {
      await api.deleteDraft(id);
      const next = await api.chatState();
      setState(next);
      await refreshDrafts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  };

  const download = () => {
    if (!state?.is_complete) return;
    downloadDocumentPdf(
      state.sections,
      `${state.filename_slug || "document"}.pdf`,
    );
  };

  const logout = async () => {
    await api.logout();
    router.replace("/login");
  };

  if (!email || !state) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-bone-50 text-ink-500">
        <div className="flex items-center gap-3 text-sm">
          <Spinner />
          <span>Loading your drafts...</span>
        </div>
      </main>
    );
  }

  const subtitle = state.document_name
    ? `Filling in your ${state.document_name} via chat.`
    : "Describe what you need and the assistant will pick the right template.";

  return (
    <main className="flex h-screen flex-col bg-bone-50 text-ink-900">
      <header className="h-14 shrink-0 border-b border-ink-900/10">
        <div className="mx-auto flex h-full max-w-[96rem] items-center justify-between px-6">
          <Link
            href="/"
            className="font-serif text-xl font-semibold tracking-tight text-ink-900"
          >
            LexDraft
          </Link>
          <div className="flex items-center gap-4 text-sm">
            <span className="hidden text-ink-500 sm:inline">{email}</span>
            <button
              onClick={logout}
              className="rounded-md border border-ink-900/15 bg-white px-3 py-1.5 text-ink-700 transition hover:border-ink-900/30 hover:text-ink-900"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid min-h-0 w-full max-w-[96rem] flex-1 grid-cols-[15rem_minmax(0,1fr)_minmax(0,1.3fr)] gap-5 px-6 py-5">
        <DraftsSidebar
          drafts={drafts}
          activeId={state.draft_id}
          busy={busy}
          renamingId={renamingId}
          renameTitle={renameTitle}
          onNew={newDraft}
          onSelect={selectDraft}
          onStartRename={startRename}
          onCancelRename={cancelRename}
          onCommitRename={commitRename}
          onRenameTitleChange={setRenameTitle}
          onDelete={removeDraft}
        />
        <ChatPane
          title={state.title}
          subtitle={subtitle}
          messages={state.messages}
          scrollRef={scrollRef}
          textareaRef={textareaRef}
          draft={draft}
          onDraftChange={setDraft}
          onSend={send}
          onReset={resetActive}
          sending={sending}
          busy={busy}
          error={error}
        />
        <PreviewPane state={state} onDownload={download} />
      </div>
    </main>
  );
}

/* ---------------- Drafts sidebar ---------------- */

function DraftsSidebar({
  drafts,
  activeId,
  busy,
  renamingId,
  renameTitle,
  onNew,
  onSelect,
  onStartRename,
  onCancelRename,
  onCommitRename,
  onRenameTitleChange,
  onDelete,
}: {
  drafts: DraftSummary[];
  activeId: number;
  busy: boolean;
  renamingId: number | null;
  renameTitle: string;
  onNew: () => void;
  onSelect: (id: number) => void;
  onStartRename: (d: DraftSummary) => void;
  onCancelRename: () => void;
  onCommitRename: () => void;
  onRenameTitleChange: (v: string) => void;
  onDelete: (id: number) => void;
}) {
  return (
    <aside className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-ink-900/10 bg-white">
      <div className="flex items-center justify-between border-b border-ink-900/10 px-4 py-3">
        <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-400">
          Drafts
        </span>
        <button
          onClick={onNew}
          disabled={busy}
          className="inline-flex items-center gap-1 rounded-md bg-ink-900 px-2.5 py-1 text-xs font-medium text-bone-50 transition hover:bg-ink-800 disabled:opacity-60"
        >
          <PlusIcon />
          New
        </button>
      </div>
      <ul className="flex-1 overflow-y-auto px-2 py-2">
        {drafts.length === 0 && (
          <li className="px-2 py-3 text-xs text-ink-400">No drafts yet.</li>
        )}
        {drafts.map((d) => {
          const isActive = d.id === activeId;
          const isRenaming = renamingId === d.id;
          const subline = d.document_name ?? "No document picked";
          const progress =
            d.total_count > 0 ? `${d.filled_count}/${d.total_count}` : "—";
          return (
            <li key={d.id}>
              <div
                className={`group mt-0.5 rounded-md border px-3 py-2 transition ${
                  isActive
                    ? "border-ink-900/15 bg-bone-100"
                    : "border-transparent hover:bg-bone-100/60"
                }`}
              >
                {isRenaming ? (
                  <input
                    autoFocus
                    value={renameTitle}
                    onChange={(e) => onRenameTitleChange(e.target.value)}
                    onBlur={onCommitRename}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") onCommitRename();
                      if (e.key === "Escape") onCancelRename();
                    }}
                    className="w-full rounded border border-ink-900/20 bg-white px-2 py-1 text-sm text-ink-900 focus:border-ink-900/40 focus:outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelect(d.id)}
                    className="block w-full text-left"
                  >
                    <div className="flex items-center gap-2">
                      {isActive && (
                        <span
                          aria-hidden
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-brass-600"
                        />
                      )}
                      <span
                        className={`truncate text-sm ${
                          isActive ? "font-medium text-ink-900" : "text-ink-700"
                        }`}
                      >
                        {d.title}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-ink-400">
                      <span className="truncate">{subline}</span>
                      <span className="ml-2 shrink-0 tabular-nums">
                        {progress}
                      </span>
                    </div>
                  </button>
                )}
                {!isRenaming && (
                  <div className="mt-1.5 flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                    <button
                      onClick={() => onStartRename(d)}
                      className="rounded px-1.5 py-0.5 text-[11px] text-ink-500 hover:bg-bone-200 hover:text-ink-800"
                    >
                      Rename
                    </button>
                    <button
                      onClick={() => onDelete(d.id)}
                      className="rounded px-1.5 py-0.5 text-[11px] text-ink-500 hover:bg-red-100 hover:text-red-700"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

/* ---------------- Chat pane ---------------- */

function ChatPane({
  title,
  subtitle,
  messages,
  scrollRef,
  textareaRef,
  draft,
  onDraftChange,
  onSend,
  onReset,
  sending,
  busy,
  error,
}: {
  title: string;
  subtitle: string;
  messages: ChatMessage[];
  scrollRef: React.RefObject<HTMLDivElement | null>;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  draft: string;
  onDraftChange: (v: string) => void;
  onSend: () => void;
  onReset: () => void;
  sending: boolean;
  busy: boolean;
  error: string | null;
}) {
  return (
    <section
      aria-label="Chat"
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-ink-900/10 bg-bone-100"
    >
      <div className="flex items-start justify-between gap-3 border-b border-ink-900/10 px-5 py-4">
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-serif text-lg font-semibold text-ink-900">
            {title}
          </h2>
          <p className="mt-0.5 truncate text-xs text-ink-500">{subtitle}</p>
        </div>
        <button
          onClick={onReset}
          disabled={busy || sending}
          className="shrink-0 rounded-md border border-ink-900/15 bg-bone-50 px-2.5 py-1.5 text-xs font-medium text-ink-700 transition hover:border-ink-900/30 hover:text-ink-900 disabled:opacity-60"
        >
          Start over
        </button>
      </div>
      <div
        ref={scrollRef}
        className="flex-1 space-y-4 overflow-y-auto px-5 py-5"
      >
        {messages.map((m, i) => (
          <MessageBubble key={i} message={m} />
        ))}
        {sending && (
          <div className="flex items-center gap-2 text-xs text-ink-400">
            <TypingDots />
            <span>LexDraft is thinking...</span>
          </div>
        )}
      </div>
      {error && (
        <div className="mx-5 mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}
      <form
        className="border-t border-ink-900/10 bg-bone-100 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          onSend();
        }}
      >
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            autoFocus
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSend();
              }
            }}
            rows={2}
            disabled={sending || busy}
            placeholder="Describe what you need..."
            className="min-h-[52px] flex-1 resize-none rounded-md border border-ink-900/15 bg-white px-3 py-2.5 text-sm text-ink-900 shadow-sm transition placeholder:text-ink-400 focus:border-ink-900/40 focus:outline-none focus:ring-2 focus:ring-ink-900/10 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={sending || busy || !draft.trim()}
            className="rounded-md bg-ink-900 px-4 py-2.5 text-sm font-medium text-bone-50 shadow-sm transition hover:bg-ink-800 disabled:opacity-60"
          >
            Send
          </button>
        </div>
      </form>
    </section>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
          isUser
            ? "bg-ink-900 text-bone-50"
            : "border border-ink-900/10 bg-white text-ink-800"
        }`}
      >
        {message.content}
      </div>
    </div>
  );
}

/* ---------------- Preview pane ---------------- */

function PreviewPane({
  state,
  onDownload,
}: {
  state: ChatState;
  onDownload: () => void;
}) {
  return (
    <section
      aria-label="Document preview"
      className="relative flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-ink-900/10 bg-white"
    >
      <div className="flex items-center justify-between gap-3 border-b border-ink-900/10 px-6 py-4">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-400">
            Preview
          </div>
          <div className="mt-0.5 truncate font-serif text-lg font-semibold text-ink-900">
            {state.document_name ?? "No document selected"}
          </div>
        </div>
        <DownloadButton state={state} onClick={onDownload} />
      </div>
      <div className="flex-1 overflow-y-auto">
        {state.is_complete ? (
          <DocumentView sections={state.sections} />
        ) : state.document_type_id ? (
          <CollectingState
            docName={state.document_name ?? "your document"}
            filled={state.filled_count}
            total={state.total_count}
            fields={state.field_specs}
          />
        ) : (
          <SelectionState />
        )}
      </div>
    </section>
  );
}

function DownloadButton({
  state,
  onClick,
}: {
  state: ChatState;
  onClick: () => void;
}) {
  const remaining = state.total_count - state.filled_count;
  const title = state.is_complete
    ? "Download your document as PDF"
    : state.document_type_id
      ? `${remaining} more ${remaining === 1 ? "field" : "fields"} needed`
      : "Choose a document first";
  return (
    <button
      onClick={onClick}
      disabled={!state.is_complete}
      title={title}
      className={`inline-flex shrink-0 items-center gap-2 rounded-md px-4 py-2 text-xs font-medium shadow-sm transition focus:outline-none focus:ring-2 focus:ring-ink-900 focus:ring-offset-2 focus:ring-offset-white ${
        state.is_complete
          ? "bg-ink-900 text-bone-50 hover:bg-ink-800"
          : "cursor-not-allowed border border-ink-900/10 bg-bone-50 text-ink-300"
      }`}
    >
      <DownloadIcon />
      Download PDF
    </button>
  );
}

function DocumentView({ sections }: { sections: Section[] }) {
  return (
    <article className="mx-auto max-w-2xl px-10 py-12 text-[0.95rem] leading-relaxed text-ink-800">
      {sections.map((section, idx) => (
        <section key={section.heading} className={idx === 0 ? "" : "mt-8"}>
          {idx === 0 ? (
            <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink-900">
              {section.heading}
            </h1>
          ) : (
            <h2 className="font-serif text-lg font-semibold text-ink-900">
              {section.heading}
            </h2>
          )}
          <div className="mt-3 space-y-3">
            {section.body.map((p, i) => (
              <p key={i} className="whitespace-pre-wrap text-ink-700">
                {p}
              </p>
            ))}
          </div>
        </section>
      ))}
    </article>
  );
}

function SelectionState() {
  return (
    <div className="flex h-full flex-col items-center justify-center px-8 py-12 text-center">
      <DocumentOutlineIcon />
      <h3 className="mt-6 font-serif text-xl font-semibold text-ink-900">
        Your document will appear here
      </h3>
      <p className="mt-2 max-w-sm text-sm text-ink-500">
        Tell LexDraft in the chat which document you need, or just describe
        the situation in your own words. The assistant will pick a template
        and walk you through every field.
      </p>
    </div>
  );
}

function CollectingState({
  docName,
  filled,
  total,
  fields,
}: {
  docName: string;
  filled: number;
  total: number;
  fields: FieldSpec[];
}) {
  const pct = total > 0 ? Math.round((filled / total) * 100) : 0;
  const remaining = total - filled;
  return (
    <div className="mx-auto max-w-md px-8 py-12">
      <p className="font-serif text-lg font-semibold text-ink-900">
        Filling in your {docName}
      </p>
      <p className="mt-1 text-sm text-ink-500">
        {remaining === 0
          ? "All fields collected — generating your document..."
          : `Answer the remaining ${remaining === 1 ? "question" : "questions"} in chat to see your document.`}
      </p>
      <div className="mt-6 flex items-center justify-between text-xs font-medium text-ink-700">
        <span>
          {filled} of {total} fields
        </span>
        <span className="tabular-nums text-ink-400">{pct}%</span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={filled}
        aria-valuemin={0}
        aria-valuemax={total}
        className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-bone-200"
      >
        <div
          className="h-full rounded-full bg-ink-900 transition-[width] duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      <ul className="mt-7 space-y-2 text-left text-sm">
        {fields.map((s) => (
          <li key={s.name} className="flex items-center gap-3">
            <span
              aria-hidden
              className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition ${
                s.filled
                  ? "border-ink-900 bg-ink-900 text-bone-50"
                  : "border-ink-200 bg-white"
              }`}
            >
              {s.filled && <CheckIcon />}
            </span>
            <span className={s.filled ? "text-ink-800" : "text-ink-400"}>
              {s.label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- Icons ---------------- */

function PlusIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      fill="currentColor"
      className="h-3 w-3"
    >
      <path d="M10 4a.75.75 0 0 1 .75.75V9.25h4.5a.75.75 0 0 1 0 1.5h-4.5v4.5a.75.75 0 0 1-1.5 0v-4.5h-4.5a.75.75 0 0 1 0-1.5h4.5v-4.5A.75.75 0 0 1 10 4Z" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      fill="currentColor"
      className="h-3.5 w-3.5"
    >
      <path d="M10 3a.75.75 0 0 1 .75.75v7.69l2.22-2.22a.75.75 0 1 1 1.06 1.06l-3.5 3.5a.75.75 0 0 1-1.06 0l-3.5-3.5a.75.75 0 1 1 1.06-1.06l2.22 2.22V3.75A.75.75 0 0 1 10 3Z" />
      <path d="M3.75 14.5a.75.75 0 0 1 .75.75V17h11v-1.75a.75.75 0 0 1 1.5 0v2.5a.75.75 0 0 1-.75.75H3.75a.75.75 0 0 1-.75-.75v-2.5a.75.75 0 0 1 .75-.75Z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-2.5 w-2.5">
      <path
        fillRule="evenodd"
        d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0L3.3 9.7a1 1 0 0 1 1.4-1.4l3.8 3.8 6.8-6.8a1 1 0 0 1 1.4 0Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function Spinner() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      className="h-4 w-4 animate-spin text-ink-500"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="2"
        className="opacity-25"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1" aria-hidden>
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink-400" />
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink-400 [animation-delay:0.15s]" />
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink-400 [animation-delay:0.3s]" />
    </span>
  );
}

function DocumentOutlineIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 64 64"
      fill="none"
      className="h-14 w-14 text-ink-300"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path
        d="M18 10h20l10 10v34a2 2 0 0 1-2 2H18a2 2 0 0 1-2-2V12a2 2 0 0 1 2-2Z"
        strokeLinejoin="round"
      />
      <path d="M38 10v10h10" strokeLinejoin="round" />
      <path d="M24 30h16M24 38h16M24 46h10" strokeLinecap="round" />
    </svg>
  );
}
