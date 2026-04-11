# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Prelegal is a project managed under the **sportsiqtech** Atlassian workspace. The product shipped from this project is branded **LexDraft** (starting PL-6) — use "Prelegal" only for repo/Jira/internal references, and "LexDraft" in all user-facing copy, metadata, UI, and generated document attribution.

## Jira Integration

- **Workspace**: `sportsiqtech.atlassian.net`
- **Project**: Prelegal
- **Project Key**: `PL`
- **Project ID**: `10067`
- **Issue Types**: Task, Epic, Subtask

Always use the sportsiqtech workspace and project key `PL` when interacting with Jira. There is no separate Prelegal workspace.

## Repository Layout

- `templates/` — open-license legal document templates in markdown. Added in PL-1.
- `catalog.json` — index of every template with category, source, filename, and license.
- `frontend/` — Next.js 15 app (PL-2, refactored in PL-3, chat UI in PL-4, multi-document creator in PL-5, multi-draft + rebrand in PL-6).
- `backend/` — FastAPI + SQLModel + SQLite (PL-3, OpenAI chat in PL-4, multi-document framework in PL-5, multi-draft + drafts API in PL-6).
- `Dockerfile` — multi-stage single-image build running Next.js + FastAPI (PL-3).
- `scripts/` — `start.sh`, `stop.sh`, `entrypoint.sh`.
- `.env` (repo root, gitignored) — holds `OPENAI_API_KEY`. `scripts/start.sh` passes it through to the container via `--env-file`.

## Frontend (`frontend/`)

**Stack:** Next.js 15 (App Router, `output: "standalone"`), React 19, TypeScript, Tailwind v4, jspdf 4.

**Structure:**
- `app/page.tsx` — landing page.
- `app/login/page.tsx`, `app/signup/page.tsx` — auth pages (Suspense-wrapped).
- `app/_components/auth-form.tsx` — shared signup/login form.
- `app/creator/page.tsx` — chat-driven document creator (PL-5). Chat pane on the left, document preview on the right. Empty states for "no document selected" and "filling in fields" (with progress bar + checklist). Download button overlaid top-right of the preview, disabled until `is_complete`.
- `lib/api.ts` — fetch wrapper calling `/api/*` with `credentials: "include"`. Exports `ChatState`, `FieldSpec`, `Section`, `DocumentSummary` types and `api.chatState`/`chatSend`/`chatReset`/`listDocuments`.
- `lib/pdf.ts` — `generateDocumentPdf` / `downloadDocumentPdf` using jspdf (PDF generation stays client-side, generic over any document type).
- `middleware.ts` — redirects unauthenticated `/creator` → `/login?next=...`.
- `next.config.ts` — rewrites `/api/:path*` → `${BACKEND_URL}/api/:path*` (default `http://127.0.0.1:8000`).

**Commands (run from `frontend/`):**
```
npm run dev     # dev server on http://localhost:3000 (needs backend running too)
npm run build   # production build + type check
npm run lint    # eslint
```

Node is provided via nvm at `~/.nvm/versions/node/v24.14.1/`. Prepend it to `PATH` if `node` is missing.

## Backend (`backend/`)

**Stack:** Python 3.12, FastAPI, SQLModel, SQLite, bcrypt, OpenAI SDK. Managed with `uv`.

**Structure:**
- `app/main.py` — FastAPI app, lifespan `init_db()`, router mounts (auth, chat, drafts, documents).
- `app/config.py` — env-based settings. Reads `../.env` and `.env` so the repo-root `.env` works from `backend/` too.
- `app/db.py` — SQLModel engine + `init_db` + `get_db` dep. `init_db` drops the obsolete PL-4 `mnda_draft` table and performs the PL-6 `document_draft` schema migration (captures legacy single-per-user rows, lets SQLModel rebuild the table with `title`/`is_active`, reinserts them as the user's active draft).
- `app/models.py` — `User`, `Session`, `DocumentDraft` tables. `DocumentDraft` is many-per-user with `title`, `is_active`, `created_at`, `updated_at` (PL-6).
- `app/sessions.py` — server-side session table + `pl_session` httpOnly cookie + `current_user` dep.
- `app/auth.py` — `/api/auth/{signup,login,logout,me}`. `/api/auth/google/{start,callback}` return 501 (placeholder).
- `app/documents/` — per-document definitions (PL-5). `types.py` holds `DocumentType`/`FieldSpec`/`Section` dataclasses and shared render helpers (`fmt_long_date`, `coerce_int`, `unit_word`, `field_value`). `registry.py` builds `REGISTRY: dict[id, DocumentType]` from the 6 document modules and exposes `completion_count`/`is_complete`/`field_is_filled`. The 6 per-document files (`mnda.py`, `employment_offer.py`, `cloud_service.py`, `dpa.py`, `design_partner.py`, `ai_addendum.py`) each export a `DOCUMENT = DocumentType(...)` constant with a deterministic `render(fields)` function.
- `app/llm.py` — OpenAI client singleton + two-phase agent: `run_selection_turn` (picks the document type via `select_document_type` or `suggest_alternative` tools) and `run_collection_turn` (dynamic `update_fields` tool built from the active `DocumentType.fields`). Uses `gpt-4.1-mini` by default, overridable via `OPENAI_MODEL`. The selection prompt answers "what can you build?" with supported documents by name + category and invites the user to describe their situation for a best-fit recommendation.
- `app/chat.py` — hosts three routers: `/api/chat/{state,message,reset}`, `/api/drafts` (list/create/activate/rename/delete), and `/api/documents` (supported document listing). Every user can have many `DocumentDraft` rows; exactly one is `is_active` at a time and chat routes operate on that active draft. `ChatState` includes `draft_id` and `title` on top of the PL-5 fields. Selecting a document type auto-titles the active draft if it still has the default "Untitled draft" name. Chat routes return 503 if `OPENAI_API_KEY` is missing. All routes are auth-gated.
- `tests/test_smoke.py` — pytest smoke (health, auth, documents listing, chat state/reset, 503 path, per-document render sanity, drafts CRUD lifecycle, per-user draft isolation).

**Commands (run from `backend/`):**
```
uv sync                  # install deps
uv run pytest -q         # tests
uv run uvicorn app.main:app --reload --port 8000
```

SQLite lives at `backend/data/dev.db` (gitignored).

## Docker (root)

Multi-stage `Dockerfile` builds the Next.js standalone bundle, `uv sync`s the backend, and in the runtime stage installs Node on `python:3.12-slim` to run both processes. `scripts/entrypoint.sh` launches uvicorn on 127.0.0.1:8000 and `node server.js` on 0.0.0.0:3000, and `wait -n` exits on either process termination.

**Run:**
```
./scripts/start.sh   # docker build + docker run -d -p 3000:3000 --name prelegal
./scripts/stop.sh    # docker rm -f prelegal
```

On macOS the Docker CLI is at `/Applications/Docker.app/Contents/Resources/bin/docker`; prepend it to `PATH` if needed.

## Licensing

- Common Paper templates under `templates/` are CC BY 4.0 — attribution required.
- Open Agreements templates are MIT — retain copyright and permission notice.
- The document creator generates documents derived from their respective CC BY 4.0 / MIT sources. Each document's `render()` function in `backend/app/documents/` includes an Attribution section in the output pointing back to the original template.
