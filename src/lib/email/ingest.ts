// Turn one emailed attachment into rows and save them. Server-only (uses the service-role client).
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseOtcWorkbook, parseRxWorkbook } from "../parsers";
import type { OtcRow, RxRow } from "../types";
import { classifyAttachment, detectStore, otcPeriod } from "./classify";

export interface Attachment {
  filename: string;
  subject: string;
  sender: string;
  receivedAt: string;
  buf: ArrayBuffer;
}

export type Prepared =
  | { status: "skipped"; reason: string; kind?: string; location?: string | null }
  | { status: "ready"; kind: "rx"; location: string; rows: RxRow[]; errors: string[]; period: { start: string; end: string } }
  | { status: "ready"; kind: "otc"; location: string; rows: OtcRow[]; errors: string[]; period: { start: string; end: string } };

export function prepareAttachment(a: Attachment): Prepared {
  const kind = classifyAttachment(a.filename, a.subject, a.buf);
  if (!kind) return { status: "skipped", reason: "Not an Rx or OTC report" };
  const location = detectStore(a.filename, a.subject);
  if (!location) return { status: "skipped", kind, location, reason: "No store code in filename or subject" };

  if (kind === "rx") {
    const { rows, errors } = parseRxWorkbook(a.buf, location);
    if (!rows.length) return { status: "skipped", kind, location, reason: "0 rows parsed — layout may not match the Rx Analytics report" };
    const dates = rows.map((r) => r.date_filled).sort();
    return { status: "ready", kind, location, rows, errors, period: { start: dates[0], end: dates[dates.length - 1] } };
  }
  const period = otcPeriod(a.receivedAt, a.filename, a.subject);
  const { rows, errors } = parseOtcWorkbook(a.buf, location, period.start, period.end);
  if (!rows.length) return { status: "skipped", kind, location, reason: "0 rows parsed from OTC report" };
  return { status: "ready", kind, location, rows, errors, period };
}

/**
 * Rx: upsert on (date_filled, rx_number, location) and UPDATE existing rows —
 *     compound cost/profit changes after pharmacist precheck, so re-sent reports must overwrite.
 * OTC: month-to-date reports grow daily, so replace that store's rows for the month, then insert.
 */
export async function saveReport(db: SupabaseClient, p: Extract<Prepared, { status: "ready" }>): Promise<number> {
  if (p.kind === "rx") {
    let saved = 0;
    for (let i = 0; i < p.rows.length; i += 500) {
      const { error, count } = await db
        .from("rx_transactions")
        .upsert(p.rows.slice(i, i + 500), { onConflict: "date_filled,rx_number,location", count: "exact" });
      if (error) throw new Error(error.message);
      saved += count ?? 0;
    }
    return saved;
  }
  const del = await db.from("otc_transactions").delete().eq("location", p.location).eq("period_start", p.period.start);
  if (del.error) throw new Error(del.error.message);
  const { error } = await db.from("otc_transactions").insert(p.rows);
  if (error) throw new Error(error.message);
  return p.rows.length;
}
