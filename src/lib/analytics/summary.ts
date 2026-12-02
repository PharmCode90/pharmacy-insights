import type { OtcRow, PayerTier, RxRow } from "../types";

const n = (v: number | null | undefined) => (v == null ? 0 : Number(v) || 0);
export const active = (rx: RxRow[]) => rx.filter((r) => r.is_reversed !== true);

export interface TierStat { tier: PayerTier; revenue: number; profit: number; count: number; neg: number; margin: number }
export interface MonthStat { month: string; rxRevenue: number; rxProfit: number; rxCount: number; otcRevenue: number; otcProfit: number; compoundProfit: number }

export function computeSummary(rxAll: RxRow[], otcAll: OtcRow[]) {
  const rx = active(rxAll);
  const otc = otcAll.filter((o) => !o.is_shipping);

  let rxRevenue = 0, rxProfit = 0, compoundRevenue = 0, compoundProfit = 0, compoundCount = 0, negCount = 0;
  const tiers = new Map<PayerTier, TierStat>();
  const months = new Map<string, MonthStat>();
  const payers = new Map<string, { payer: string; tier: PayerTier; count: number; revenue: number; profit: number; neg: number }>();
  const compounds = new Map<string, { drug: string; count: number; revenue: number; profit: number }>();

  const month = (k: string) => {
    let m = months.get(k);
    if (!m) months.set(k, (m = { month: k, rxRevenue: 0, rxProfit: 0, rxCount: 0, otcRevenue: 0, otcProfit: 0, compoundProfit: 0 }));
    return m;
  };

  for (const r of rx) {
    const rev = n(r.total_paid), prof = n(r.net_profit);
    rxRevenue += rev; rxProfit += prof;
    if (prof < 0) negCount++;
    const t = tiers.get(r.payer_tier) ?? { tier: r.payer_tier, revenue: 0, profit: 0, count: 0, neg: 0, margin: 0 };
    t.revenue += rev; t.profit += prof; t.count++; if (prof < 0) t.neg++;
    tiers.set(r.payer_tier, t);
    const m = month(r.date_filled.slice(0, 7));
    m.rxRevenue += rev; m.rxProfit += prof; m.rxCount++;
    const pk = r.payer_name || "(blank)";
    const p = payers.get(pk) ?? { payer: pk, tier: r.payer_tier, count: 0, revenue: 0, profit: 0, neg: 0 };
    p.count++; p.revenue += rev; p.profit += prof; if (prof < 0) p.neg++;
    if (!r.is_compound) p.tier = r.payer_tier; // show the PBM tier, not "Compound"
    payers.set(pk, p);
    if (r.is_compound) {
      compoundRevenue += rev; compoundProfit += prof; compoundCount++;
      m.compoundProfit += prof;
      const ck = r.drug_name || "(unknown)";
      const c = compounds.get(ck) ?? { drug: ck, count: 0, revenue: 0, profit: 0 };
      c.count++; c.revenue += rev; c.profit += prof;
      compounds.set(ck, c);
    }
  }

  let otcRevenue = 0, otcProfit = 0;
  for (const o of otc) {
    otcRevenue += n(o.revenue); otcProfit += n(o.profit);
    const m = month(o.period_start.slice(0, 7));
    m.otcRevenue += n(o.revenue); m.otcProfit += n(o.profit);
  }

  const totalRevenue = rxRevenue + otcRevenue;
  const totalProfit = rxProfit + otcProfit;
  const inHouseProfit = tiers.get("In-House")?.profit ?? 0;
  // Non-PBM profit = compound + in-house Rx + OTC (everything not PBM-adjudicated)
  const nonPbmProfit = compoundProfit + inHouseProfit + otcProfit;
  const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : 0);

  return {
    rxCount: rx.length,
    rxRevenue, rxProfit, rxMargin: pct(rxProfit, rxRevenue),
    otcRevenue, otcProfit,
    totalRevenue, totalProfit, totalMargin: pct(totalProfit, totalRevenue),
    compoundCount, compoundRevenue, compoundProfit, compoundMargin: pct(compoundProfit, compoundRevenue),
    nonPbmProfit, nonPbmShare: pct(nonPbmProfit, totalProfit),
    negCount, negPct: pct(negCount, rx.length),
    tiers: [...tiers.values()].map((t) => ({ ...t, margin: pct(t.profit, t.revenue) })).sort((a, b) => b.profit - a.profit),
    monthly: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)),
    payers: [...payers.values()]
      .map((p) => ({ ...p, margin: pct(p.profit, p.revenue), negPct: pct(p.neg, p.count) }))
      .sort((a, b) => b.profit - a.profit),
    topCompounds: [...compounds.values()]
      .map((c) => ({ ...c, margin: pct(c.profit, c.revenue) }))
      .sort((a, b) => b.profit - a.profit)
      .slice(0, 15),
  };
}

export type Summary = ReturnType<typeof computeSummary>;
