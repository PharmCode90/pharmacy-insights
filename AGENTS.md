# Pharmacy Insights — notes for AI coding agents (Claude Code, Codex, Cursor, Copilot…)

Pharmacy analytics dashboard (Vite + React + TypeScript + Tailwind v4 + Recharts, optional Supabase).
Rebuilt from the Lovable "Lawrence Insights" app; core analytics only.

## Commands
- `npm run dev` — local app at http://localhost:5173
- `npm test` — Vitest; run after any change to `src/lib/**`
- `npm run build` — typecheck + production build (Vercel runs this)
- `api/` functions only run on Vercel (or `vercel dev`); the Email page preview works locally on demo data

## Layout
- `src/config.ts` — all per-pharmacy settings (read from `.env`). No Supabase keys → demo mode.
- `src/lib/parsers.ts` — PioneerRx Rx (fixed 29-column xlsx) and OTC parsers, payer-tier rules.
- `src/lib/analytics/*` — pure functions: `summary`, `growth`, `batchPlanner`, `pl`. No I/O. Tested in `src/lib/analytics.test.ts`.
- `src/lib/data.ts` — the only file that talks to Supabase or demo data.
- `src/demo/generate.ts` — seeded synthetic data. Never put real patient data here.
- `src/pages/*` — one file per screen.
- `supabase/migrations/` — 0001 core schema, 0002 email tables (report_imports, email_recipients).
- `api/` — Vercel functions. `inbound.ts` (Resend email.received webhook → save PioneerRx reports),
  `send-report.ts` (cron/staff → summary emails). `api/_lib` is shared, not routes.
- `src/lib/email/` — `classify.ts` (report type + store from filename/content), `ingest.ts` (parse + save),
  `reports.ts` (email ranges + HTML). Pure except `saveReport`/`loadReportData`, which take a Supabase client.
- `pioneer-reports/` — PioneerRx saved-report (.rpx) files and the column map the parser expects.
- `EMAIL_SETUP.md` — Resend/Vercel/PioneerRx setup.
- `docs/build_guide.py` → `docs/Pharmacy-Insights-Setup-Guide.pdf`. Report names come from the table in
  `pioneer-reports/README.md`; after editing that table run `python3 docs/build_guide.py` (needs reportlab + pypdf).

## First-time setup (when helping fill in .env)
In-house is decided by BIN, and the pharmacy must confirm which BIN(s) are its in-house accounts — don't guess.
1. Ask for a recent Rx Analytics export and run `npm run check:bins -- <file>`.
2. Show the BIN list (payer names, payer types, Rx counts) and ask: "Which of these BINs are your in-house accounts?"
3. Put only the BINs they confirm in `VITE_IN_HOUSE_BINS` (comma-separated). Every claim on those BINs counts as In-House.

## Rules that matter
- Always exclude `is_reversed = true` Rx (use `active()` in `summary.ts`).
- Payer tier order: Compound → confirmed in-house BIN (`VITE_IN_HOUSE_BINS`) → Medicaid → Part D → Commercial → Cash (in-house) → Other.
- P&L opex counts only `category = 'Operating Expense'`.
- OTC: zero-cost rows get the assumed margin from config; shipping/delivery lines are excluded.
- Compound cost/profit is only correct after pharmacist precheck (usually 1–2 days); $0-cost compounds are flagged, not trusted.
- `compoundKey()` defines formula identity for the batch planner (VCP = HRT cream, mg/mL = mg/gm except VBC, AG ignored except T3/T4). Change it only with a test.
- Keep analytics in `src/lib/analytics` as pure functions; pages only render.
- Reports are de-identified, but keep RLS on, never log rows, never commit `.env`, and never add names/DOB/address/member IDs to parsers.
- Outgoing emails are aggregates only — never add patient IDs or Rx numbers (`email.test.ts` checks).
- Rx saves UPSERT and update existing rows (precheck changes compound cost). OTC saves replace a store's month.
- Code reachable from `api/` must use relative imports (no `@/`) and no `import.meta` — Vercel compiles it as CommonJS.
- Server secrets (`SUPABASE_SERVICE_ROLE_KEY`, `RESEND_*`, `CRON_SECRET`) are never `VITE_`-prefixed.

## Scaling note
Analytics run in the browser on fetched rows. Fine to ~100k rows per range. Past that, move the
aggregation into a Postgres function (Lawrence Insights does this: `dashboard_summary`, `growth_insights`).
