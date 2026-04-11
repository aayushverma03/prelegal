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
- `frontend/` — Next.js 15 app (PL-2, refactored in PL-3).
- `backend/` — FastAPI + SQLModel + SQLite (PL-3).
- `Dockerfile` — multi-stage single-image build running Next.js + FastAPI (PL-3).
- `scripts/` — `start.sh`, `stop.sh`, `entrypoint.sh`.

## Frontend (`frontend/`)

**Stack:** Next.js 15 (App Router, `output: "standalone"`), React 19, TypeScript, Tailwind v4, jspdf 4.

**Structure:**
- `app/page.tsx` — landing page.
- `app/login/page.tsx`, `app/signup/page.tsx` — auth pages (Suspense-wrapped).
- `app/_components/auth-form.tsx` — shared signup/login form.
- `app/creator/page.tsx` — MNDA creator (gated by `pl_session` cookie).
- `lib/mnda-template.ts` — `MndaInput`/`MndaSection` types and `defaultMndaInput`. Section building is server-side.
- `lib/api.ts` — fetch wrapper calling `/api/*` with `credentials: "include"`.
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

**Stack:** Python 3.12, FastAPI, SQLModel, SQLite, bcrypt. Managed with `uv`.

**Structure:**
- `app/main.py` — FastAPI app, lifespan `init_db()`, router mounts.
- `app/config.py` — env-based settings (`DATABASE_URL`, `SESSION_SECRET`, Google client id/secret).
- `app/db.py` — SQLModel engine + `init_db` + `get_db` dep.
- `app/models.py` — `User`, `Session` tables.
- `app/sessions.py` — server-side session table + `pl_session` httpOnly cookie + `current_user` dep.
- `app/auth.py` — `/api/auth/{signup,login,logout,me}`. `/api/auth/google/{start,callback}` return 501 (placeholder).
- `app/mnda.py` — `POST /api/mnda/build` (auth-gated) ports `buildMndaSections` to Python.
- `tests/test_smoke.py` — pytest end-to-end smoke (health, auth, gated build).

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
