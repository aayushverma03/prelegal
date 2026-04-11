# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Prelegal is a project managed under the **sportsiqtech** Atlassian workspace.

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
- `frontend/` — Next.js 15 app (PL-2, refactored in PL-3, chat UI in PL-4).
- `backend/` — FastAPI + SQLModel + SQLite (PL-3, OpenAI chat in PL-4).
- `Dockerfile` — multi-stage single-image build running Next.js + FastAPI (PL-3).
- `scripts/` — `start.sh`, `stop.sh`, `entrypoint.sh`.
- `.env` (repo root, gitignored) — holds `OPENAI_API_KEY`. `scripts/start.sh` passes it through to the container via `--env-file`.

## Frontend (`frontend/`)

**Stack:** Next.js 15 (App Router, `output: "standalone"`), React 19, TypeScript, Tailwind v4, jspdf 4.

**Structure:**
- `app/page.tsx` — landing page.
- `app/login/page.tsx`, `app/signup/page.tsx` — auth pages (Suspense-wrapped).
- `app/_components/auth-form.tsx` — shared signup/login form.
- `app/creator/page.tsx` — chat-driven MNDA creator (PL-4). Chat pane on the left, live preview on the right, download button overlaid on the preview once `is_complete` is true.
- `lib/mnda-template.ts` — `MndaInput`/`MndaSection`/`MndaParty` types and `defaultMndaInput`. Section building is server-side.
- `lib/api.ts` — fetch wrapper calling `/api/*` with `credentials: "include"`. Includes `chatState`/`chatSend`/`chatReset`.
- `lib/pdf.ts` — `downloadMndaPdf` using jspdf (PDF generation stays client-side).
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
- `app/main.py` — FastAPI app, lifespan `init_db()`, router mounts.
- `app/config.py` — env-based settings. Reads `../.env` and `.env` so the repo-root `.env` works from `backend/` too.
- `app/db.py` — SQLModel engine + `init_db` + `get_db` dep.
- `app/models.py` — `User`, `Session`, `MndaDraft` tables.
- `app/sessions.py` — server-side session table + `pl_session` httpOnly cookie + `current_user` dep.
- `app/auth.py` — `/api/auth/{signup,login,logout,me}`. `/api/auth/google/{start,callback}` return 501 (placeholder).
- `app/mnda.py` — `POST /api/mnda/build` and `build_sections(input)` (Python port of the MNDA template).
- `app/llm.py` — OpenAI wrapper + `update_mnda_fields` tool definition + agent loop (≤3 iterations per turn). Uses `gpt-4.1-mini` by default, overridable via `OPENAI_MODEL`.
- `app/chat.py` — `/api/chat/{state,message,reset}`, all auth-gated. One `MndaDraft` row per user, stores `input_json` + `messages_json`. Returns `{messages, input, sections, is_complete}`. Chat routes return 503 if `OPENAI_API_KEY` is missing.
- `tests/test_smoke.py` — pytest smoke (health, auth, gated build, chat state/reset, 503 path).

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
- The MNDA creator generates documents derived from the Common Paper Mutual NDA v1.0 and includes an attribution footer.
