// POST /api/inbound — Resend "email.received" webhook.
// PioneerRx emails a scheduled report to your Resend receiving address; this saves it.
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { prepareAttachment, saveReport } from "../src/lib/email/ingest";
import { adminDb, emailAddress, need, rawBody, resend } from "./_lib/server";

/** INBOUND_ALLOWED_SENDERS="reports@pioneerrx.com,@yourpharmacy.com" — exact addresses or @domains. */
function senderAllowed(sender: string): boolean {
  const list = (process.env.INBOUND_ALLOWED_SENDERS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const addr = emailAddress(sender);
  return list.some((rule) => (rule.startsWith("@") ? addr.endsWith(rule) : addr === rule));
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).end();
  const payload = await rawBody(req);

  const client = resend();
  let event: { type: string; created_at: string; data: { email_id: string; from: string; subject: string; created_at?: string } };
  try {
    event = client.webhooks.verify({
      payload,
      headers: {
        id: String(req.headers["svix-id"] ?? ""),
        timestamp: String(req.headers["svix-timestamp"] ?? ""),
        signature: String(req.headers["svix-signature"] ?? ""),
      },
      webhookSecret: need("RESEND_WEBHOOK_SECRET"),
    }) as unknown as typeof event;
  } catch {
    return res.status(400).json({ error: "Invalid signature" });
  }
  if (event.type !== "email.received") return res.status(200).json({ ignored: event.type });

  const db = adminDb();
  const { email_id, from, subject = "" } = event.data;
  const receivedAt = event.data.created_at ?? event.created_at ?? new Date().toISOString();
  const log = (row: Record<string, unknown>) =>
    db.from("report_imports").insert({ source: "email", sender: from, subject, email_id, received_at: receivedAt, ...row });

  // Anyone can email the address, and attachments may hold PHI — only accept known senders.
  if (!senderAllowed(from)) {
    await log({ status: "skipped", message: `Sender not in INBOUND_ALLOWED_SENDERS: ${emailAddress(from)}` });
    return res.status(200).json({ skipped: "sender" });
  }

  const { data: list, error } = await client.emails.receiving.attachments.list({ emailId: email_id });
  if (error || !list) {
    await log({ status: "failed", message: `Could not list attachments: ${error?.message ?? "unknown"}` });
    return res.status(500).json({ error: "attachments" }); // non-2xx → Resend retries
  }
  if (!list.data.length) await log({ status: "skipped", message: "Email had no attachments" });

  const results = [];
  for (const att of list.data) {
    const filename = att.filename ?? "attachment";
    try {
      const file = await fetch(att.download_url);
      if (!file.ok) throw new Error(`Download failed (${file.status})`);
      const prepared = prepareAttachment({ filename, subject, sender: from, receivedAt, buf: await file.arrayBuffer() });
      if (prepared.status === "skipped") {
        await log({ filename, kind: prepared.kind ?? null, location: prepared.location ?? null, status: "skipped", message: prepared.reason });
        results.push({ filename, status: "skipped" });
        continue;
      }
      const saved = await saveReport(db, prepared);
      await log({
        filename, kind: prepared.kind, location: prepared.location,
        period_start: prepared.period.start, period_end: prepared.period.end,
        rows_parsed: prepared.rows.length, rows_saved: saved, status: "success",
        message: prepared.errors.length ? `${prepared.errors.length} rows skipped` : null,
      });
      results.push({ filename, status: "success", rows: saved });
    } catch (e) {
      await log({ filename, status: "failed", message: (e as Error).message });
      results.push({ filename, status: "failed" });
    }
  }
  return res.status(200).json({ results });
}
