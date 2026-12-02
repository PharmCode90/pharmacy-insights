// GET /api/send-report?kind=daily|weekly|monthly
// Called by Vercel Cron (Bearer CRON_SECRET) or by a signed-in user from the Email page.
// Optional: &to=someone@x.com (staff only) sends a test to one address instead of the list.
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { buildReportEmail, loadReportData, localToday, type ReportKind } from "../src/lib/email/reports";
import { adminDb, isCron, isStaff, need, resend } from "./_lib/server";

const KINDS: ReportKind[] = ["daily", "weekly", "monthly"];

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const cron = isCron(req.headers);
  if (!cron && !(await isStaff(req.headers))) return res.status(401).json({ error: "Unauthorized" });

  const kind = String(req.query.kind ?? "daily") as ReportKind;
  if (!KINDS.includes(kind)) return res.status(400).json({ error: "kind must be daily, weekly or monthly" });

  const db = adminDb();
  let to: string[];
  if (!cron && req.query.to) {
    to = [String(req.query.to)];
  } else {
    const { data, error } = await db.from("email_recipients").select("email").eq("is_active", true).eq(kind, true);
    if (error) return res.status(500).json({ error: error.message });
    to = (data ?? []).map((r) => r.email);
  }
  if (!to.length) return res.status(200).json({ sent: 0, note: `No active ${kind} recipients` });

  const email = buildReportEmail(kind, await loadReportData(db, kind, localToday()));
  // One message per recipient so addresses aren't shared with each other.
  const client = resend();
  const { data, error } = await client.batch.send(
    to.map((addr) => ({ from: need("REPORT_FROM_EMAIL"), to: addr, subject: email.subject, html: email.html, text: email.text })),
  );
  if (error) return res.status(502).json({ error: error.message });
  return res.status(200).json({ sent: data?.data?.length ?? to.length, subject: email.subject });
}
