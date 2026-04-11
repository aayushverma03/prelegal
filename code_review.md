# Code Review — PL-2 Mutual NDA Creator

**Scope:** Next.js prototype under `frontend/` implementing the Mutual NDA
creator for PL-2.

**Files reviewed:**
- `frontend/app/page.tsx`
- `frontend/app/layout.tsx`
- `frontend/lib/mnda-template.ts`
- `frontend/lib/pdf.ts`

**Pre-review checks:** `npm run build` clean, `npm run lint` clean, Node
smoke test (`scripts/smoke-test.mjs`) produces a valid PDF with all merged
field values (9/9 assertions pass).

---

## 1. Bugs / correctness

| Sev | Location | Issue | Fix |
|---|---|---|---|
| medium | `lib/mnda-template.ts` `defaultMndaInput.effectiveDate` | `new Date().toISOString().slice(0,10)` uses UTC, so users west of UTC see the wrong default near midnight. | Compute local `YYYY-MM-DD` from `getFullYear/getMonth/getDate`. |
| medium | `app/page.tsx` `mndaTermYears` / `confidentialityTermYears` onChange | `Number(e.target.value)` returns `NaN` when the user clears the field, which renders "NaN years" in the preview and breaks the `min=1` contract. | Parse with fallback to 1 (and respect `min`). |
| low | `lib/pdf.ts` `writeLines` | No orphan control: a heading can land on the last line of a page with its body on the next. | Before a heading, if remaining space < ~3 lines, force `addPage()`. |

## 2. Accessibility

| Sev | Location | Issue | Fix |
|---|---|---|---|
| medium | `app/page.tsx` `PartyFieldset` | `htmlFor={`${legend}-company`}` produces ids with a space (`"Party 1-company"`). Valid HTML5 but fragile and bad for CSS selectors / tests. | Slugify the legend or accept an explicit `idPrefix` prop. |
| low | `app/page.tsx` Download button | No loading / success feedback for screen readers. | Optional `aria-live` region (skipped — prototype scope). |

## 3. DRY / elegance

| Sev | Location | Issue | Fix |
|---|---|---|---|
| medium | `app/page.tsx` inputs | The same Tailwind class string is repeated ~7 times for every input / textarea. | Extract a module-level `inputClass` constant. |

## 4. Security

| Sev | Location | Issue | Fix |
|---|---|---|---|
| low | `app/page.tsx` external link to CC licence | `rel="noreferrer"` present but `noopener` is missing. | `rel="noopener noreferrer"`. |

All user input flows to React text nodes and `doc.text()` — both treat
strings as data, not HTML. No `dangerouslySetInnerHTML`, no `innerHTML`. The
XSS surface is effectively zero. Filename slug is already sanitized to
`[a-z0-9-]` before `doc.save`, so no path-injection risk.

## 5. UX polish (deferred — prototype scope)

- Warning when confidentiality term is less than MNDA term (legally odd).
- "Generating…" button state during `doc.save`.
- `@media print` stylesheet for Ctrl+P fallback.
- `<datalist>` of common governing-law states.

These are intentionally not addressed in this PR.

## 6. Things deliberately left alone

- Single `page.tsx` file — splitting into more components / routes is
  over-engineering for a prototype.
- Client-side jspdf — no server route, puppeteer, or react-pdf.
- Inline template strings in `mnda-template.ts` — no JSON / MDX / i18n.
- Plain `useState` — no Zustand, Redux, react-hook-form, or zod.
- Utility-class Tailwind — no design-system abstraction.

---

## Fix plan for this PR

Will fix in follow-up commit, then re-run build / lint / smoke test:

1. UTC-safe local-date default in `mnda-template.ts`.
2. `NaN`-safe number parsing in `page.tsx` for both term inputs.
3. Slugified `PartyFieldset` input ids.
4. Extract `inputClass` constant to remove repetition.
5. Add `noopener` to the external link.
6. Heading orphan control in `pdf.ts`.
