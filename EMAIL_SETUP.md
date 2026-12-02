# Email setup

Two flows, both run on Vercel functions in `api/`:

| Flow | What happens | Code |
|---|---|---|
| **In** | PioneerRx emails a scheduled report → Resend receives it → `/api/inbound` saves the rows | `api/inbound.ts`, `src/lib/email/classify.ts`, `src/lib/email/ingest.ts` |
| **Out** | Vercel Cron calls `/api/send-report` → summary email to your recipient list | `api/send-report.ts`, `src/lib/email/reports.ts`, `vercel.json` |

Prereqs: the app is already on Vercel and connected to Supabase (README steps 1–7).

## 1. Database (2 min)
Supabase → SQL Editor → paste `supabase/migrations/0002_email.sql` → Run.

## 2. Resend (10 min)
1. Create a Resend account. **Domains** → add a domain you own (e.g. `reports.yourpharmacy.com`) and add the DNS records it shows. This is the *from* address for outgoing reports.
2. **Receiving**: copy your receiving address (`<anything>@<id>.resend.app`), or enable receiving on your domain with the MX record Resend shows. Pick one address for PioneerRx, e.g. `pioneer@<id>.resend.app`.
3. **Webhooks** → Add endpoint `https://<your-app>.vercel.app/api/inbound`, event **email.received**. Copy the signing secret.
4. **API Keys** → create a key.

## 3. Vercel environment variables (3 min)
Project → Settings → Environment Variables. Add, then redeploy:

| Name | Value |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API → service_role (server only — never prefix with `VITE_`) |
| `RESEND_API_KEY` | from step 2.4 |
| `RESEND_WEBHOOK_SECRET` | from step 2.3 |
| `REPORT_FROM_EMAIL` | `Pharmacy Insights <reports@reports.yourpharmacy.com>` (verified domain) |
| `INBOUND_ALLOWED_SENDERS` | the address PioneerRx sends from, or `@yourdomain.com`. Comma-separated. |
| `CRON_SECRET` | any long random string (Vercel sends it to cron calls) |
| `VITE_STORE_CODES` | codes in your report filenames, e.g. `DT=Downtown,NS=Northside` |
| `APP_URL` | optional — your app URL, adds an "Open the dashboard" link to emails |
| `REPORT_TIMEZONE` | optional — default `America/Chicago` |

Don't know PioneerRx's sender address yet? Leave `INBOUND_ALLOWED_SENDERS` as your own domain, send one test report, and the **Email** page's log will show the rejected sender — copy it in.

## 4. PioneerRx (10 min per store)
Import the saved reports in `pioneer-reports/` and schedule them to email the receiving address — step-by-step clicks are in `pioneer-reports/README.md`. Naming rules the app relies on:

- **Store code in the filename or subject** — `DT Rx Analytics.xlsx`, `NS Retail Analytics.xlsx`. No code → the file is logged as skipped.
- **Rx report**: the 29-column Rx Analytics layout. Daily, saved search covering the last 7 days, so precheck cost corrections flow back in — rows are updated, never duplicated.
- **OTC report**: month-to-date item sales. Each send replaces that store's rows for the month.
- Excel (.xlsx) attachments. PDFs are ignored.

## 5. Recipients
App → **Email** → add addresses, tick Daily / Weekly / Monthly, hit **Send test**.

Schedule (`vercel.json`, times in UTC):
- Daily — Tue–Sat ~6:30 CT, covers the prior day
- Weekly — Monday ~6:45 CT, covers Mon–Sun
- Monthly — 2nd of the month ~7:15 CT, last month + growth and prescriber movement

Check your Vercel plan's cron limits; on a limited plan keep only the daily job and send weekly/monthly from the Email page.

## Privacy
The included PioneerRx reports are de-identified — no names, addresses, phone numbers or DOBs.
- **Outgoing** emails are totals only (no patient IDs, no Rx numbers). A test enforces this.
- **Incoming** reports: if you customize the export, keep names, DOB, address, phone and insurance member IDs out of it.
- Quick check with your compliance contact: the Rx report keeps fill dates, Rx numbers and an internal patient ID, which the app needs for de-duplication and patient counts. Most pharmacies are fine with this; confirm once for yours.
- The webhook rejects unsigned requests and unknown senders. The service-role key lives only in Vercel.
