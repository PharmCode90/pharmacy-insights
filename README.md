# Pharmacy Insights

Rx, OTC and compounding analytics for independent pharmacies: payer-tier margins, growth and
prescriber trends, a compound batch planner, and a monthly P&L. Runs on demo data out of the box.

**Start here:** `docs/Pharmacy-Insights-Setup-Guide.pdf` — step-by-step guide with a fillable setup worksheet.

## See it in 2 minutes (no accounts)
```bash
npm install
npm run dev
```
Open http://localhost:5173. Everything you see is synthetic.

## Make it yours (mastermind playbook)

| Step | What you do | Time |
|---|---|---|
| 1 | Get the code: github.com/PharmCode90/pharmacy-insights → "Use this template" (keep your copy private) | 1 min |
| 2 | Open the folder in Claude Code: *"Install everything and run the app locally"* — demo data | 10 min |
| 3 | Copy `.env.example` → `.env`; set pharmacy name, stores, store codes | 5 min |
| 4 | Supabase project → SQL Editor → run `supabase/migrations/0001_core.sql` and `0002_email.sql`; add staff users | 10 min |
| 5 | Import the two `.rpx` files into PioneerRx; export 13 months of Rx Analytics per store and upload on **Import** | 15 min |
| 6 | Confirm your in-house BIN(s) from the Import page's BIN review; enter monthly labor/opex on **Costs** | 10 min |
| 7 | Deploy: import the repo in Vercel, add the `VITE_` values, Deploy | 10 min |
| 8 | Email: schedule the PioneerRx searches, set up Resend — `EMAIL_SETUP.md` | 25 min |

The full walkthrough with a fillable worksheet is `docs/Pharmacy-Insights-Setup-Guide.pdf`.

From then on, every change is one sentence to Claude Code, e.g.
- "Add a page that ranks drugs by profit per Rx, with the same filters as the dashboard."
- "Our OTC export calls the cost column `Unit Cost`. Make the parser accept it and add a test."
- "Flag any payer whose negative-claim rate is over 10% this month."

The business rules (reversals, payer tiers, precheck timing, in-house BIN) are in `AGENTS.md`.
Claude Code loads it through `CLAUDE.md`; Codex, Cursor and Copilot read `AGENTS.md` directly. Using ChatGPT or
another tool instead of Claude Code? Type the same requests from the guide into it.

### Why this instead of a hosted app builder
- **No credit meter.** You pay for your Claude plan, not per edit.
- **You own the code.** Plain React + Postgres in your GitHub; any developer can pick it up.
- **Business rules are tested.** `npm test` catches a broken payer-tier or batch rule before it ships.

## Privacy
The PioneerRx reports in `pioneer-reports/` are de-identified, and outgoing emails carry totals only.
Good hygiene still applies:
- Keep row-level security on (the migration does this) and turn off public sign-ups in Supabase Auth.
- Don't add patient names, DOB, address or member IDs to the exports.
- Don't commit real exports to the repo; use demo mode for screenshots and demos.
- Confirm once with your compliance contact that the de-identified Rx report (fill date, Rx #, internal patient ID) fits your policies.

## What's included vs. the full Lawrence Insights app
Included: Rx/OTC import (upload or emailed from PioneerRx), payer tiers, dashboard, Growth & Compounding
Insights, Batch Planner, P&L, and daily/weekly/monthly emailed summaries.
Left out: McKesson ingestion, inventory, will-call, SSO. Each is a
"build me X" away in Claude Code.
