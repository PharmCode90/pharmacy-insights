// Decide what an emailed PioneerRx attachment is and which store it belongs to.
// Ported from Lawrence Insights gmail-classify.ts / locations.ts, trimmed to Rx + OTC.
import * as XLSX from "xlsx";
import { CONFIG } from "../../config";

export type ReportKind = "rx" | "otc";

const norm = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/** Store from filename first, then subject. Codes match as whole tokens: "DT_Rx_Analytics.xlsx" → DT. */
export function detectStore(filename: string, subject: string): string | null {
  const token = (code: string) => new RegExp(`(^|[^a-z0-9])${code.toLowerCase()}([^a-z0-9]|$)`);
  for (const text of [filename, subject].map((s) => s.toLowerCase())) {
    for (const [code, store] of Object.entries(CONFIG.storeCodes)) if (token(code).test(text)) return store;
    for (const store of CONFIG.locations) if (text.includes(store.toLowerCase())) return store;
  }
  return null;
}

/** Filename/subject guess. Content check (detectShape) has the final say for spreadsheets. */
export function guessKind(filename: string, subject: string): ReportKind | null {
  if (!/\.(xlsx|xls|csv)$/i.test(filename)) return null;
  const s = `${filename} ${subject}`.toLowerCase();
  if (/\botc\b|retail|front[\s_-]*end|item[\s_-]*(sales|sold)|pos[\s_-]*sales/.test(s)) return "otc";
  if (/\brx\b|rx[\s_-]|prescription|analytics/.test(s)) return "rx";
  return null;
}

/**
 * Signature check:
 * - rx: Rx Analytics layout — date in col A, Rx # in B, 29 columns, numeric net profit in X.
 * - otc: a header row naming an item column and a sales/revenue column.
 */
export function detectShape(buf: ArrayBuffer): ReportKind | "unknown" {
  try {
    const wb = XLSX.read(buf, { cellDates: true });
    const grid = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null });
    const isDate = (v: unknown) =>
      v instanceof Date ? !isNaN(v.getTime()) : typeof v === "number" ? v > 30000 && v < 80000 : /^\d{1,4}[-/]\d{1,2}[-/]\d{1,4}/.test(String(v ?? "").trim());
    const isNum = (v: unknown) => typeof v === "number" || /^\(?-?\$?[\d,]+(\.\d+)?\)?$/.test(String(v ?? "").trim());
    let rx = 0;
    for (const r of grid) {
      if (r && isDate(r[0]) && norm(r[1]) && r.length >= 29 && isNum(r[23])) rx++;
      if (rx >= 3) return "rx";
    }
    for (const r of grid.slice(0, 10)) {
      const cells = (r ?? []).map(norm);
      const item = cells.some((c) => /^item ?name$|^item$|^product$|^description$/.test(c));
      const money = cells.some((c) => /total paid|revenue|sales|net sales|ext price/.test(c));
      if (item && money) return "otc";
    }
    if (rx > 0) return "rx";
  } catch { /* unreadable */ }
  return "unknown";
}

export function classifyAttachment(filename: string, subject: string, buf: ArrayBuffer): ReportKind | null {
  const guess = guessKind(filename, subject);
  if (!/\.(xlsx|xls|csv)$/i.test(filename)) return null;
  const shape = detectShape(buf);
  return shape === "unknown" ? guess : shape;
}

/**
 * OTC exports carry no dates. Scheduled reports are month-to-date as of the send:
 * period = 1st of the month → day before the email arrived (or the arrival day if it's the 1st).
 * A date range in the subject or filename ("11/01/2026-11/30/2026") overrides this.
 */
export function otcPeriod(receivedAt: string, filename: string, subject: string): { start: string; end: string } {
  const m = `${subject} ${filename}`.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\D+(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  const iso = (mo: string, d: string, y: string) => `${y.length === 2 ? "20" + y : y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  if (m) return { start: iso(m[1], m[2], m[3]), end: iso(m[4], m[5], m[6]) };
  // Treat the arrival time in the pharmacy's local day (Central by default).
  const local = new Date(new Date(receivedAt).toLocaleString("en-US", { timeZone: (typeof process !== "undefined" && process.env.REPORT_TIMEZONE) || "America/Chicago" }));
  const end = new Date(local);
  if (end.getDate() > 1) end.setDate(end.getDate() - 1);
  const f = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { start: f(end).slice(0, 8) + "01", end: f(end) };
}
