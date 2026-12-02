// Monthly P&L per store: Rx + OTC gross profit − labor − operating expenses.
import type { LaborRow, OpexRow, OtcRow, RxRow } from "../types";
import { active } from "./summary";

const n = (v: number | null | undefined) => (v == null ? 0 : Number(v) || 0);

export interface PlMonth {
  month: string;
  rxRevenue: number; rxProfit: number;
  otcRevenue: number; otcProfit: number;
  grossProfit: number; labor: number; opex: number; net: number; netMargin: number;
}

/** Fraction of a month covered when the data stops mid-month (so a 2-day December doesn't carry a full month of costs). */
function coverage(month: string, through?: string) {
  if (!through || through.slice(0, 7) !== month) return 1;
  const [y, m] = month.split("-").map(Number);
  return Number(through.slice(8, 10)) / new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function computePl(rx: RxRow[], otc: OtcRow[], labor: LaborRow[], opex: OpexRow[], through?: string): PlMonth[] {
  const m = new Map<string, PlMonth>();
  const get = (k: string) => {
    let x = m.get(k);
    if (!x) m.set(k, (x = { month: k, rxRevenue: 0, rxProfit: 0, otcRevenue: 0, otcProfit: 0, grossProfit: 0, labor: 0, opex: 0, net: 0, netMargin: 0 }));
    return x;
  };
  for (const r of active(rx)) { const x = get(r.date_filled.slice(0, 7)); x.rxRevenue += n(r.total_paid); x.rxProfit += n(r.net_profit); }
  for (const o of otc) { if (o.is_shipping) continue; const x = get(o.period_start.slice(0, 7)); x.otcRevenue += n(o.revenue); x.otcProfit += n(o.profit); }
  for (const l of labor) get(l.month.slice(0, 7)).labor += (n(l.pharmacist_wages) + n(l.technician_wages) + n(l.benefits_taxes) + n(l.other_labor)) * coverage(l.month.slice(0, 7), through);
  // Only 'Operating Expense' rows — other categories double-count (COGS, owner draws, etc.)
  for (const o of opex) if (o.category === "Operating Expense") get(o.month.slice(0, 7)).opex += n(o.amount) * coverage(o.month.slice(0, 7), through);
  return [...m.values()]
    .map((x) => {
      const grossProfit = x.rxProfit + x.otcProfit;
      const net = grossProfit - x.labor - x.opex;
      const rev = x.rxRevenue + x.otcRevenue;
      return { ...x, grossProfit, net, netMargin: rev > 0 ? (net / rev) * 100 : 0 };
    })
    .sort((a, b) => a.month.localeCompare(b.month));
}
