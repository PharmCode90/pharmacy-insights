// One data layer, two backends: in-memory demo data, or your Supabase project.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { CONFIG, IS_DEMO } from "@/config";
import { generateDemoData } from "@/demo/generate";
import type { DateRange, LaborRow, OpexRow, OtcRow, RxRow } from "./types";

export const supabase: SupabaseClient | null = IS_DEMO
  ? null
  : createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey);

let demo: ReturnType<typeof generateDemoData> | null = null;
const getDemo = () => (demo ??= generateDemoData(CONFIG.locations));

const inRange = (d: string, r: DateRange) => d >= r.start && d <= r.end;
const inLoc = (loc: string, r: DateRange) => !r.location || r.location === loc;

/** Page past PostgREST's 1000-row cap. */
async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const PAGE = 1000;
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

const RX_COLS =
  "location,date_filled,rx_number,is_compound,is_generic,patient_id,payer_name,payer_type_raw,payer_tier,bin,drug_name,ndc,qty,days_supply,net_profit,acq_cost,total_paid,margin_pct,prescriber,is_reversed";

export async function getRx(r: DateRange): Promise<RxRow[]> {
  if (!supabase) return getDemo().rx.filter((x) => inRange(x.date_filled, r) && inLoc(x.location, r));
  return fetchAll<RxRow>((from, to) => {
    let q = supabase!.from("rx_transactions").select(RX_COLS).gte("date_filled", r.start).lte("date_filled", r.end);
    if (r.location) q = q.eq("location", r.location);
    return q.order("date_filled").range(from, to) as any;
  });
}

export async function getOtc(r: DateRange): Promise<OtcRow[]> {
  if (!supabase) return getDemo().otc.filter((x) => x.period_start >= r.start.slice(0, 8) + "01" && x.period_end <= r.end && inLoc(x.location, r));
  return fetchAll<OtcRow>((from, to) => {
    let q = supabase!.from("otc_transactions").select("*").gte("period_start", r.start.slice(0, 8) + "01").lte("period_end", r.end);
    if (r.location) q = q.eq("location", r.location);
    return q.range(from, to) as any;
  });
}

export async function getCosts(r: DateRange): Promise<{ labor: LaborRow[]; opex: OpexRow[] }> {
  const ms = r.start.slice(0, 8) + "01";
  if (!supabase) {
    const d = getDemo();
    const f = <T extends { month: string; location: string }>(xs: T[]) => xs.filter((x) => x.month >= ms && x.month <= r.end && inLoc(x.location, r));
    return { labor: f(d.labor), opex: f(d.opex) };
  }
  const q = (t: string) => {
    let b = supabase!.from(t).select("*").gte("month", ms).lte("month", r.end);
    if (r.location) b = b.eq("location", r.location);
    return b;
  };
  const [l, o] = await Promise.all([q("labor_costs"), q("opex_costs")]);
  if (l.error) throw new Error(l.error.message);
  if (o.error) throw new Error(o.error.message);
  return { labor: (l.data ?? []) as LaborRow[], opex: (o.data ?? []) as OpexRow[] };
}

export interface MonthCosts {
  location: string;
  pharmacist_wages: number;
  technician_wages: number;
  benefits_taxes: number;
  other_labor: number;
  operating_expense: number;
}

/** Labor + operating expense for one month (month = yyyy-MM-01), one row per store. */
export async function getMonthCosts(month: string): Promise<MonthCosts[]> {
  const { labor, opex } = await getCosts({ start: month, end: month });
  return CONFIG.locations.map((location) => {
    const l = labor.find((x) => x.location === location && x.month.slice(0, 7) === month.slice(0, 7));
    const o = opex.filter((x) => x.location === location && x.month.slice(0, 7) === month.slice(0, 7) && x.category === "Operating Expense");
    return {
      location,
      pharmacist_wages: Number(l?.pharmacist_wages ?? 0),
      technician_wages: Number(l?.technician_wages ?? 0),
      benefits_taxes: Number(l?.benefits_taxes ?? 0),
      other_labor: Number(l?.other_labor ?? 0),
      operating_expense: o.reduce((a, x) => a + Number(x.amount), 0),
    };
  });
}

export async function saveMonthCosts(month: string, rows: MonthCosts[]) {
  const labor = rows.map(({ operating_expense: _o, ...r }) => ({ ...r, month }));
  const opex = rows.map((r) => ({ location: r.location, month, category: "Operating Expense", amount: r.operating_expense }));
  if (!supabase) {
    const d = getDemo();
    d.labor = d.labor.filter((x) => x.month !== month).concat(labor);
    d.opex = d.opex.filter((x) => !(x.month === month && x.category === "Operating Expense")).concat(opex);
    return;
  }
  const l = await supabase.from("labor_costs").upsert(labor, { onConflict: "location,month" });
  if (l.error) throw new Error(l.error.message);
  const o = await supabase.from("opex_costs").upsert(opex, { onConflict: "location,month,category" });
  if (o.error) throw new Error(o.error.message);
}

/** Upsert parsed rows. Demo mode keeps them in memory for the session. */
export async function saveRx(rows: RxRow[]) {
  if (!supabase) {
    const d = getDemo();
    const key = (x: RxRow) => `${x.date_filled}|${x.rx_number}|${x.location}`;
    const existing = new Set(d.rx.map(key));
    const fresh = rows.filter((x) => !existing.has(key(x)));
    d.rx.push(...fresh);
    return { inserted: fresh.length, duplicates: rows.length - fresh.length };
  }
  // Update existing rows: compound cost/profit changes after pharmacist precheck.
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabase
      .from("rx_transactions")
      .upsert(rows.slice(i, i + 500), { onConflict: "date_filled,rx_number,location" });
    if (error) throw new Error(error.message);
  }
  return { inserted: rows.length, duplicates: 0 };
}

export async function saveOtc(rows: OtcRow[]) {
  if (!supabase) {
    getDemo().otc.push(...rows);
    return { inserted: rows.length, duplicates: 0 };
  }
  // Same rule as emailed reports: a store's OTC rows for a month are replaced, not appended.
  const { location, period_start } = rows[0] ?? {};
  if (location) {
    const del = await supabase.from("otc_transactions").delete().eq("location", location).eq("period_start", period_start);
    if (del.error) throw new Error(del.error.message);
  }
  const { error } = await supabase.from("otc_transactions").insert(rows);
  if (error) throw new Error(error.message);
  return { inserted: rows.length, duplicates: 0 };
}

/* ---------------- email ---------------- */

export interface ImportLog {
  id: string; received_at: string; source: string; sender: string | null; subject: string | null; filename: string | null;
  kind: string | null; location: string | null; period_start: string | null; period_end: string | null;
  rows_parsed: number; rows_saved: number; status: string; message: string | null;
}
export interface Recipient { id?: string; email: string; name: string | null; daily: boolean; weekly: boolean; monthly: boolean; is_active: boolean }

export async function getImports(): Promise<ImportLog[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from("report_imports").select("*").order("received_at", { ascending: false }).limit(50);
  if (error) throw new Error(error.message);
  return data as ImportLog[];
}

export async function getRecipients(): Promise<Recipient[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from("email_recipients").select("*").order("email");
  if (error) throw new Error(error.message);
  return data as Recipient[];
}

export async function saveRecipient(r: Recipient) {
  if (!supabase) return;
  const { error } = await supabase.from("email_recipients").upsert({ ...r, email: r.email.trim().toLowerCase() }, { onConflict: "email" });
  if (error) throw new Error(error.message);
}

export async function deleteRecipient(id: string) {
  if (!supabase) return;
  const { error } = await supabase.from("email_recipients").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/** Ask the server to send a report now (to one address for a test, or to the list). */
export async function sendReportNow(kind: string, to?: string) {
  if (!supabase) throw new Error("Connect Supabase to send email");
  const { data } = await supabase.auth.getSession();
  const qs = new URLSearchParams({ kind, ...(to ? { to } : {}) });
  const res = await fetch(`/api/send-report?${qs}`, { headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Send failed (${res.status})`);
  return body as { sent: number; subject?: string; note?: string };
}

/** Rows for an email preview, from whichever backend is active. */
export async function getPreviewRows(start: string, end: string) {
  const [rx, otc] = await Promise.all([getRx({ start, end }), getOtc({ start, end })]);
  return { rx, otc };
}
