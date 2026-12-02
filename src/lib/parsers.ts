// PioneerRx report parsers — ported from Lawrence Insights (src/lib/report-parser.ts).
import * as XLSX from "xlsx";
import { CONFIG } from "../config";
import type { OtcRow, PayerTier, RxRow } from "./types";

const norm = (s: unknown) => String(s ?? "").trim();
const lc = (s: unknown) => norm(s).toLowerCase();

export const num = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  if (typeof v === "number") return v;
  const s = String(v).replace(/[$,\s]/g, "").replace(/^\(([^)]+)\)$/, "-$1");
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
};
const intOrNull = (v: unknown) => {
  const n = num(v);
  return n == null ? null : Math.round(n);
};
const boolish = (v: unknown) => ["yes", "true", "y", "1"].includes(lc(v));

/** Lowercase, all whitespace removed — collapses PDF-wrap artifacts ("Standar d" → "standard"). */
export const squash = (s: unknown) => String(s ?? "").replace(/\s+/g, "").toLowerCase();

const cleanStr = (v: unknown) =>
  norm(String(v ?? "").replace(/\s+/g, " "))
    .replace(/([A-Za-z])\s+([a-z])/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();

export function toIsoDate(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (v instanceof Date) {
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
  }
  if (typeof v === "number") {
    const d = XLSX.SSF.parse_date_code(v);
    if (!d) return null;
    return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
  }
  const s = norm(v);
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (m) {
    let [, mo, da, yr] = m;
    if (yr.length === 2) yr = "20" + yr;
    return `${yr}-${mo.padStart(2, "0")}-${da.padStart(2, "0")}`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return null;
}

/** Trim and collapse whitespace. Names are kept as PioneerRx prints them. */
export function normalizePayerName(raw: string | null | undefined): string | null {
  const s = norm(raw).replace(/\s+/g, " ");
  return s || null;
}

export const isInHouseBin = (bin: string | null | undefined, bins = CONFIG.inHouseBins) => bins.includes(norm(bin));

/** 5-tier payer classification (plus Other). Compound always wins. */
export function classifyTier(args: {
  is_compound: boolean;
  bin: string | null;
  payer_type_raw: string | null;
  payer_name?: string | null;
}): PayerTier {
  if (args.is_compound) return "Compound";
  // In-house = a BIN the pharmacy confirmed as its own (VITE_IN_HOUSE_BINS).
  if (isInHouseBin(args.bin)) return "In-House";
  const t = squash(args.payer_type_raw);
  if (t === "medicaid/welfare" || t === "medicaid") return "Medicaid";
  if (t === "medicarepartd" || t === "medicarepartb" || t === "medicare") return "Medicare Part D";
  if (t === "standard" || t === "commercial") return "Commercial";
  if (t === "cash") return "In-House";
  return "Other";
}

/**
 * PioneerRx "Rx Analytics" export, locked 29-column layout.
 * Row 1 = title, rows 2–4 = wrapped headers, data from row 5.
 * Rows without a date in column A (section breaks) are skipped.
 */
export function parseRxWorkbook(buf: ArrayBuffer, location: string) {
  const wb = XLSX.read(buf, { cellDates: true });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const matrix: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: null, blankrows: false });
  const C = {
    date: 0, rx: 1, compound: 3, patient: 4, generic: 5,
    payer: 9, payerType: 10, bin: 12, drug: 14, ndc: 17,
    qty: 20, days: 21, netProfit: 23, acqCost: 25, totalPaid: 27, prescriber: 28,
  };
  const rows: RxRow[] = [];
  const errors: string[] = [];
  for (let i = 4; i < matrix.length; i++) {
    const r = matrix[i];
    if (!r) continue;
    const date_filled = toIsoDate(r[C.date]);
    const rx_number = cleanStr(r[C.rx]);
    if (!date_filled || !rx_number) continue;
    try {
      const is_compound = boolish(r[C.compound]);
      const bin = cleanStr(r[C.bin]) || null;
      const payer_type_raw = cleanStr(r[C.payerType]) || null;
      const payer_name = normalizePayerName(cleanStr(r[C.payer]));
      const total_paid = num(r[C.totalPaid]);
      const net_profit = num(r[C.netProfit]);
      rows.push({
        location,
        date_filled,
        rx_number,
        is_compound,
        is_generic: boolish(r[C.generic]),
        patient_id: cleanStr(r[C.patient]) || null,
        payer_name,
        payer_type_raw,
        payer_tier: classifyTier({ is_compound, bin, payer_type_raw, payer_name }),
        bin,
        drug_name: cleanStr(r[C.drug]) || null,
        ndc: cleanStr(r[C.ndc]) || null,
        qty: num(r[C.qty]),
        days_supply: intOrNull(r[C.days]),
        net_profit,
        acq_cost: num(r[C.acqCost]),
        total_paid,
        margin_pct: total_paid && net_profit != null ? net_profit / total_paid : null,
        prescriber: cleanStr(r[C.prescriber]) || null,
      });
    } catch (e) {
      errors.push(`Row ${i + 1}: ${(e as Error).message}`);
    }
  }
  return { rows, errors };
}

function pick(row: Record<string, unknown>, ...candidates: string[]) {
  const slim = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const set = new Set(candidates.map(slim));
  const k = Object.keys(row).find((key) => set.has(slim(key)));
  return k ? row[k] : undefined;
}

export type CostOverride = { item_name: string; true_unit_cost: number };

/** POS / OTC item sales export. Caller supplies the period. */
export function parseOtcWorkbook(
  buf: ArrayBuffer,
  location: string,
  period_start: string,
  period_end: string,
  overrides: CostOverride[] = [],
) {
  const zeroCostMargin = CONFIG.otcZeroCostMargin;
  const overrideMap = new Map(overrides.map((o) => [lc(o.item_name), o.true_unit_cost]));
  const wb = XLSX.read(buf, { cellDates: true });
  const raw: Record<string, unknown>[] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { raw: true, defval: null });
  const rows: OtcRow[] = [];
  const errors: string[] = [];
  raw.forEach((r, i) => {
    const item_name = norm(pick(r, "ItemName", "Item Name", "Item", "Product", "Description"));
    if (!item_name) return void errors.push(`Row ${i + 2}: missing item name`);
    const qty = intOrNull(pick(r, "Total Quantity", "Qty", "Quantity", "Units Sold", "Units"));
    const revenue = num(pick(r, "Total Paid", "Revenue", "Sales", "Total Sales", "Total", "Net Sales", "Ext Price")) ?? 0;
    let cost = num(pick(r, "Total Preferred Cost", "Total Cost", "Preferred Cost", "Cost", "COGS", "Item Cost"));
    let profit = num(pick(r, "Total Gross Profit", "Gross Profit", "Profit"));
    let is_adjusted = false;
    let adjustment_reason: string | null = null;
    const override = overrideMap.get(lc(item_name));
    if (override != null && qty != null) {
      cost = override * qty;
      profit = revenue - cost;
      is_adjusted = true;
      adjustment_reason = `Cost override: $${override}/unit`;
    } else if ((cost == null || cost === 0) && revenue > 0) {
      profit = revenue * zeroCostMargin;
      cost = revenue - profit;
      is_adjusted = true;
      adjustment_reason = `Assumed ${(zeroCostMargin * 100).toFixed(0)}% margin (cost missing)`;
    } else if (profit == null && cost != null) {
      profit = revenue - cost;
    }
    const lci = lc(item_name);
    rows.push({
      location,
      period_start,
      period_end,
      item_name,
      department: norm(pick(r, "Department", "Dept", "Category")) || null,
      brand: "Other",
      qty,
      revenue,
      cost,
      profit,
      margin_pct: revenue > 0 && profit != null ? (profit / revenue) * 100 : null,
      is_adjusted,
      adjustment_reason,
      is_shipping: lci.includes("shipping") || lci.includes("delivery") || lci.includes("freight"),
    });
  });
  return { rows, errors };
}

/**
 * Setup check: every BIN in an Rx export with its payer names and claim count, and whether it's
 * currently counted as In-House. The pharmacy reviews this list and confirms its in-house BIN(s).
 */
export function binReview(rows: RxRow[], limit = 25) {
  const map = new Map<string, { bin: string; count: number; names: Map<string, number>; types: Set<string>; inHouse: boolean }>();
  for (const r of rows) {
    if (r.is_compound) continue;
    const bin = norm(r.bin) || "(blank)";
    const e = map.get(bin) ?? { bin, count: 0, names: new Map(), types: new Set(), inHouse: isInHouseBin(r.bin) };
    e.count++;
    const name = r.payer_name ?? "(blank)";
    e.names.set(name, (e.names.get(name) ?? 0) + 1);
    if (r.payer_type_raw) e.types.add(r.payer_type_raw);
    map.set(bin, e);
  }
  return [...map.values()]
    .sort((a, b) => Number(b.inHouse) - Number(a.inHouse) || b.count - a.count)
    .slice(0, limit)
    .map((e) => ({
      bin: e.bin,
      count: e.count,
      inHouse: e.inHouse,
      types: [...e.types].join(", "),
      names: [...e.names.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n).join(" · ") + (e.names.size > 3 ? ` +${e.names.size - 3} more` : ""),
    }));
}
