import type { MndaInput, MndaSection } from "./mnda-template";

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

export type MeResponse = { id: number; email: string };
export type ChatMessage = { role: "user" | "assistant"; content: string };
export type ChatState = {
  messages: ChatMessage[];
  input: MndaInput;
  sections: MndaSection[];
  is_complete: boolean;
  filled_count: number;
  total_count: number;
};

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
};
