export type ChatMessage = { role: "user" | "assistant"; content: string };

export type FieldSpec = { name: string; label: string; filled: boolean };

export type Section = { heading: string; body: string[] };

export type ChatState = {
  draft_id: number;
  title: string;
  messages: ChatMessage[];
  document_type_id: string | null;
  document_name: string | null;
  fields: Record<string, string | number>;
  field_specs: FieldSpec[];
  sections: Section[];
  filename_slug: string;
  is_complete: boolean;
  filled_count: number;
  total_count: number;
};

export type DraftSummary = {
  id: number;
  title: string;
  document_type_id: string | null;
  document_name: string | null;
  is_active: boolean;
  is_complete: boolean;
  filled_count: number;
  total_count: number;
  updated_at: string;
};

export type DocumentSummary = {
  id: string;
  name: string;
  category: string;
  short_description: string;
};

export type MeResponse = { id: number; email: string };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      if (body?.detail) detail = body.detail;
    } catch {}
    throw new Error(detail);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  me: () => request<MeResponse>("/api/auth/me"),
  signup: (email: string, password: string) =>
    request<MeResponse>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  login: (email: string, password: string) =>
    request<MeResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  logout: () => request<void>("/api/auth/logout", { method: "POST" }),
  chatState: () => request<ChatState>("/api/chat/state"),
  chatSend: (content: string) =>
    request<ChatState>("/api/chat/message", {
      method: "POST",
      body: JSON.stringify({ content }),
    }),
  chatReset: () => request<ChatState>("/api/chat/reset", { method: "POST" }),
  listDocuments: () => request<DocumentSummary[]>("/api/documents"),
  listDrafts: () => request<DraftSummary[]>("/api/drafts"),
  createDraft: () => request<ChatState>("/api/drafts", { method: "POST" }),
  activateDraft: (id: number) =>
    request<ChatState>(`/api/drafts/${id}/activate`, { method: "POST" }),
  renameDraft: (id: number, title: string) =>
    request<DraftSummary>(`/api/drafts/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ title }),
    }),
  deleteDraft: (id: number) =>
    request<void>(`/api/drafts/${id}`, { method: "DELETE" }),
};
