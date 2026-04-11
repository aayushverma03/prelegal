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

- `templates/` — open-license legal document templates in markdown (see `templates/LICENSES.md` for attribution terms). Added in PL-1.
- `catalog.json` — index of every template with category, source, filename, and license.
- `frontend/` — Next.js 15 application implementing the Mutual NDA creator (PL-2). App Router + TypeScript + Tailwind v4 + jspdf. Client-side only, no backend.

## Frontend (`frontend/`)

**Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind v4, jspdf 4.

**Structure:**
- `app/page.tsx` — single-page MNDA creator (form + live preview + Download PDF).
- `app/layout.tsx` — root layout and metadata.
- `lib/mnda-template.ts` — typed MNDA input and `buildMndaSections(input)` that merges user data into the Common Paper Mutual NDA v1.0 text.
- `lib/pdf.ts` — `generateMndaPdf` / `downloadMndaPdf` using jspdf, with orphan control for headings.
- `scripts/smoke-test.mjs` — Node-level smoke test that runs jspdf against a sample input and asserts the generated PDF contains the merged values.

**Common commands (run from `frontend/`):**
```
npm run dev     # start dev server on http://localhost:3000
npm run build   # production build + type check
npm run lint    # eslint
node scripts/smoke-test.mjs  # PDF smoke test (writes /tmp/mnda-smoke.pdf)
```

Node is provided locally via nvm at `~/.nvm/versions/node/v24.14.1/`. If `node` is not on `PATH`, run `export PATH="$HOME/.nvm/versions/node/v24.14.1/bin:$PATH"` first.

## Licensing

- Common Paper templates under `templates/` are CC BY 4.0 — attribution required.
- Open Agreements templates are MIT — retain copyright and permission notice.
- The MNDA creator generates documents derived from the Common Paper Mutual NDA v1.0 and includes an attribution footer.
