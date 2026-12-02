// Compound Batch Planner — TS port of get_compound_batch_planner() (migration 0029)
// plus computeBatch() from batch-calc.ts.
import type { RxRow } from "../types";
import { active } from "./summary";

/** Formula identity key. Keep identical to the SQL normalize_compound_key() if you add one. */
export function compoundKey(drug: string | null): string {
  let k = String(drug ?? "").toLowerCase();
  k = k.replace(/^[*\s]*(cmp)?\s*/, "");
  k = k.replace(/testosterone/g, "t").replace(/progesterone/g, "p");
  k = k.replace(/[^a-z0-9./:]/g, "");
  k = k.replace(/veggiecaps?|vegcaps?/g, "cap").replace(/^cmp/, "");
  k = k.replace(/caps/g, "cap");
  if (!/^t[34]/.test(k)) k = k.replace(/agcap/g, "cap").replace(/capag$/, "cap"); // AG label ignored except T3/T4
  k = k.replace(/vcp/g, "hrtcream").replace(/hrt$/, "hrtcream"); // VCP = HRT cream
  if (!/vbc/.test(k)) k = k.replace(/mg\/(gm|ml|g)/g, "mg/gm"); // mg/mL = mg/gm (not VBC)
  return k;
}

export function dosageForm(k: string, name: string): string {
  if (/\b(anhydrous|anh)\b/i.test(name)) return "Nonaqueous liquid";
  if (/popsicle/.test(k)) return "Popsicle";
  if (/troche/.test(k)) return "Troche";
  if (/supp/.test(k)) return "Suppository";
  if (/spray/.test(k)) return "Nasal spray";
  if (/cap/.test(k)) return "Capsule";
  if (/susp|mouthwash|solution|soln|syrup/.test(k)) return "Oral liquid";
  if (/cream|vcp|vbc|hrt|lipo|ahg|gel|olea|oint|tpc/.test(k)) return "Topical";
  return "Other";
}

export function defaultBud(k: string, form: string): number {
  if (/hrtcream/.test(k)) return 180;
  if (["Capsule", "Troche", "Suppository"].includes(form)) return 180;
  if (/prazole/.test(k) && form === "Oral liquid") return 35;
  if (["Nonaqueous liquid", "Topical"].includes(form)) return 90;
  return 14;
}

export function policyDispense(bud: number, id: string) {
  if (/(lipo|tpc)/.test(id)) return bud;
  return bud >= 180 ? 90 : bud >= 30 ? 30 : 7;
}

export interface BatchSetting { covers_weeks?: number | null; bud_days?: number | null; dispense_days?: number | null }

export interface PlannerRow {
  id: string; compound: string; form: string;
  tier: "Batch" | "Watch" | "To order"; trend: "Rising" | "Steady" | "Slowing" | "Stopped";
  rx: number; byLocation: Record<string, number>; qty: number;
  avg_wk: number; last4_wk: number; avg_fill: number; common_fill: number;
  patients: number; wks_active: number; weekly: number[]; last_fill: string; gp: number;
  bud_days: number; dispense_days: number; ds_p90: number | null;
  batch_weeks: number; batch_qty: number; capped: boolean; exceeds: boolean;
}

const mode = (xs: number[]) => {
  const c = new Map<number, number>();
  xs.forEach((x) => c.set(x, (c.get(x) ?? 0) + 1));
  return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 0;
};
const p90 = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const idx = 0.9 * (s.length - 1);
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  return s[lo] + (s[hi] - s[lo]) * (idx - lo);
};

export function computeBatchPlanner(
  rxAll: RxRow[],
  asOf: string,
  settings: Record<string, BatchSetting> = {},
  defaultCovers = 4,
): PlannerRow[] {
  const d1 = new Date(`${asOf}T00:00:00Z`);
  const d0 = new Date(d1); d0.setUTCDate(d0.getUTCDate() - 91);
  const d0s = d0.toISOString().slice(0, 10);

  const groups = new Map<string, RxRow[]>();
  for (const r of active(rxAll)) {
    if (!r.is_compound || !(Number(r.qty) > 0) || r.date_filled < d0s || r.date_filled >= asOf) continue;
    const k = compoundKey(r.drug_name);
    if (!k || k === "needcmpndc") continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }

  const out: PlannerRow[] = [];
  for (const [k, rows] of groups) {
    if (rows.length < 4) continue;
    const weekly = Array(13).fill(0);
    for (const r of rows) {
      const w = Math.floor((Date.parse(`${r.date_filled}T00:00:00Z`) - d0.getTime()) / (7 * 86400000));
      if (w >= 0 && w < 13) weekly[w] += Number(r.qty);
    }
    const qtys = rows.map((r) => Number(r.qty));
    const qty = qtys.reduce((a, b) => a + b, 0);
    const avg_wk = qty / 13;
    const last4_wk = (weekly[9] + weekly[10] + weekly[11] + weekly[12]) / 4;
    const wks_active = weekly.filter((q) => q > 0).length;
    const latest = [...rows].sort((a, b) => b.date_filled.localeCompare(a.date_filled))[0];
    const compound = String(latest.drug_name ?? "").replace(/^[*\s]*(cmp)?\s*/i, "");
    const form = dosageForm(k, compound);
    const byLocation: Record<string, number> = {};
    rows.forEach((r) => (byLocation[r.location] = (byLocation[r.location] ?? 0) + 1));
    const common_fill = mode(qtys);
    const ds_p90 = p90(rows.map((r) => Number(r.days_supply) || 0));

    const s = settings[k];
    const bud_days = s?.bud_days ?? defaultBud(k, form);
    const dispense_days = s?.dispense_days ?? policyDispense(bud_days, k);
    const maxCovers = Math.floor(Math.max(0, bud_days - dispense_days) / 7);
    const requested = s?.covers_weeks ?? defaultCovers;
    const batch_weeks = Math.min(requested, maxCovers);
    const need = Math.max(avg_wk, last4_wk) * batch_weeks;
    const batch_qty = batch_weeks === 0 ? 0 : common_fill > 0 ? Math.ceil(need / common_fill) * common_fill : Math.ceil(need);

    const tier = wks_active >= 10 && rows.length >= 13 && last4_wk > 0 ? "Batch" : wks_active >= 6 && last4_wk > 0 ? "Watch" : "To order";
    const trend = last4_wk === 0 ? "Stopped" : last4_wk / avg_wk >= 1.25 ? "Rising" : last4_wk / avg_wk <= 0.75 ? "Slowing" : "Steady";

    out.push({
      id: k, compound, form, tier, trend,
      rx: rows.length, byLocation, qty: Math.round(qty),
      avg_wk: +avg_wk.toFixed(1), last4_wk: +last4_wk.toFixed(1),
      avg_fill: +(qty / rows.length).toFixed(1), common_fill,
      patients: new Set(rows.map((r) => r.patient_id)).size, wks_active, weekly,
      last_fill: latest.date_filled, gp: Math.round(rows.reduce((a, r) => a + (Number(r.net_profit) || 0), 0)),
      bud_days, dispense_days, ds_p90: ds_p90 == null ? null : Math.round(ds_p90),
      batch_weeks, batch_qty, capped: requested > maxCovers, exceeds: ds_p90 != null && ds_p90 > dispense_days,
    });
  }
  const order = { Batch: 0, Watch: 1, "To order": 2 };
  return out.sort((a, b) => order[a.tier] - order[b.tier] || b.avg_wk - a.avg_wk);
}
