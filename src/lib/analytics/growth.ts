// Growth & Compounding Insights — TS port of growth_insights() + growth.functions.ts.
import type { RxRow } from "../types";
import { active } from "./summary";

type Kind = "retail" | "compound";
const n = (v: number | null | undefined) => (v == null ? 0 : Number(v) || 0);
const pctChange = (now: number, base: number) => (base > 0 ? ((now - base) / base) * 100 : null);
const addDays = (iso: string, d: number) => {
  const t = new Date(`${iso}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + d);
  return t.toISOString().slice(0, 10);
};

/** Merge "Smith, John MD" / "SMITH JOHN, M.D." etc. on a credential-stripped key. */
export function prescriberKey(name: string | null): string {
  return String(name ?? "")
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\b(md|do|np|pa-?c|pa|aprn|fnp|dnp|dds|dmd|dvm|od|phd|rn|cnm)\b/g, "")
    .replace(/[^a-z]/g, "");
}

export function compoundCategory(drug: string | null): string {
  const d = String(drug ?? "").toLowerCase();
  if (/estradiol|estriol|biest|progesterone|testosterone|dhea|pregnenolone|vcp|hrt/.test(d)) return "Hormones (HRT)";
  if (/\bt3\b|\bt4\b|liothyronine|levothyroxine|thyroid/.test(d)) return "Thyroid";
  if (/naltrexone|ldn/.test(d)) return "LDN";
  if (/ketoprofen|gabapentin|lidocaine|baclofen|cyclobenzaprine|diclofenac|ketamine|tetracaine/.test(d)) return "Pain & topical anesthetic";
  if (/tretinoin|hydroquinone|minoxidil|clindamycin|metronidazole|fluorouracil|5-fu/.test(d)) return "Dermatology";
  if (/sermorelin|semaglutide|tirzepatide|nad|glutathione|methylcobalamin|lipo/.test(d)) return "Wellness & injectables";
  if (/omeprazole|lansoprazole|famotidine|suspension|susp/.test(d)) return "Oral liquids";
  return "Other";
}

export function computeGrowth(rxAll: RxRow[], asOf: string) {
  const rx = active(rxAll).filter((r) => r.date_filled <= asOf);
  const kindOf = (r: RxRow): Kind => (r.is_compound ? "compound" : "retail");

  /* 1 — monthly volume per open day + margin, per location × kind */
  type Series = { month: string; location: string; kind: Kind; scripts: number; days: Set<string>; revenue: number; profit: number; zero: number; zeroRev: number };
  const series = new Map<string, Series>();
  const openDays = new Map<string, Set<string>>(); // location|month → fill dates
  for (const r of rx) {
    const month = r.date_filled.slice(0, 7);
    const key = `${month}|${r.location}|${kindOf(r)}`;
    const s = series.get(key) ?? { month, location: r.location, kind: kindOf(r), scripts: 0, days: new Set(), revenue: 0, profit: 0, zero: 0, zeroRev: 0 };
    s.scripts++; s.revenue += n(r.total_paid); s.profit += n(r.net_profit);
    if (r.is_compound && n(r.acq_cost) === 0 && n(r.total_paid) > 0) { s.zero++; s.zeroRev += n(r.total_paid); }
    series.set(key, s);
    const od = `${r.location}|${month}`;
    if (!openDays.has(od)) openDays.set(od, new Set());
    openDays.get(od)!.add(r.date_filled);
  }
  const grouped = new Map<string, Series[]>();
  for (const s of series.values()) {
    const k = `${s.location}|${s.kind}`;
    if (!grouped.has(k)) grouped.set(k, []);
    grouped.get(k)!.push(s);
  }
  const volume: { month: string; location: string; kind: Kind; scripts: number; open_days: number; per_day: number; trailing3: number | null; change_pct: number | null; flagged: boolean; revenue: number; profit: number; margin_pct: number; zero_cost_count: number; zero_cost_revenue: number }[] = [];
  for (const list of grouped.values()) {
    list.sort((a, b) => a.month.localeCompare(b.month));
    const perDays: number[] = [];
    list.forEach((s, i) => {
      const od = openDays.get(`${s.location}|${s.month}`)?.size ?? 1;
      const perDay = s.scripts / od;
      const prev = perDays.slice(Math.max(0, i - 3), i);
      const trailing3 = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : null;
      const change = trailing3 ? pctChange(perDay, trailing3) : null;
      perDays.push(perDay);
      volume.push({
        month: s.month, location: s.location, kind: s.kind, scripts: s.scripts, open_days: od,
        per_day: perDay, trailing3, change_pct: change, flagged: change != null && Math.abs(change) > 10,
        revenue: s.revenue, profit: s.profit, margin_pct: s.revenue > 0 ? (s.profit / s.revenue) * 100 : 0,
        zero_cost_count: s.zero, zero_cost_revenue: s.zeroRev,
      });
    });
  }
  volume.sort((a, b) => a.month.localeCompare(b.month));

  /* 2 — prescriber movement: last 90 days vs the 90 before */
  const recentStart = addDays(asOf, -89);
  const priorStart = addDays(asOf, -179);
  type P = { label: string; names: Map<string, number>; recent: number; prior: number; lifetime: number; recentRev: number; recentProfit: number; recentCompound: number; first: string; patients: Set<string>; locations: Set<string> };
  const presc = new Map<string, P>();
  for (const r of rx) {
    const key = prescriberKey(r.prescriber);
    if (!key) continue;
    const p = presc.get(key) ?? { label: r.prescriber!, names: new Map<string, number>(), recent: 0, prior: 0, lifetime: 0, recentRev: 0, recentProfit: 0, recentCompound: 0, first: r.date_filled, patients: new Set(), locations: new Set() };
    p.names.set(r.prescriber!, (p.names.get(r.prescriber!) ?? 0) + 1); p.lifetime++;
    if (r.date_filled < p.first) p.first = r.date_filled;
    if (r.date_filled >= recentStart) {
      p.recent++; p.recentRev += n(r.total_paid); p.recentProfit += n(r.net_profit);
      if (r.is_compound) p.recentCompound++;
      if (r.patient_id) p.patients.add(r.patient_id);
      p.locations.add(r.location);
    } else if (r.date_filled >= priorStart) p.prior++;
    presc.set(key, p);
  }
  for (const p of presc.values()) p.label = [...p.names.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const prescribers = [...presc.values()]
    .filter((p) => p.recent + p.prior >= 3)
    .map((p) => ({
      label: p.label, variants: p.names.size, recent: p.recent, prior: p.prior, lifetime: p.lifetime,
      change_pct: pctChange(p.recent, p.prior), recentRevenue: p.recentRev, recentProfit: p.recentProfit,
    }));
  const growers = prescribers
    .filter((p) => p.recent >= 5 && (p.change_pct == null || p.change_pct > 0))
    .sort((a, b) => b.recent - b.prior - (a.recent - a.prior))
    .slice(0, 25);
  const decliners = prescribers
    .filter((p) => p.lifetime >= 20 && p.prior > 0 && (p.change_pct ?? 0) < -40)
    .sort((a, b) => (a.change_pct ?? 0) - (b.change_pct ?? 0))
    .slice(0, 25);
  const newCutoff = addDays(asOf, -59);
  const newPrescribers = [...presc.values()]
    .filter((p) => p.first >= newCutoff)
    .map((p) => ({
      label: p.label, first_fill: p.first, recent: p.recent, patients: p.patients.size,
      recentRevenue: p.recentRev, recentCompound: p.recentCompound, locations: [...p.locations].join(", "),
    }))
    .sort((a, b) => b.recent - a.recent);

  /* 3 — compound categories per calendar day, flagged vs prior month */
  const cat = new Map<string, { month: string; category: string; scripts: number; revenue: number; profit: number }>();
  for (const r of rx) {
    if (!r.is_compound) continue;
    const month = r.date_filled.slice(0, 7);
    const category = compoundCategory(r.drug_name);
    const k = `${month}|${category}`;
    const c = cat.get(k) ?? { month, category, scripts: 0, revenue: 0, profit: 0 };
    c.scripts++; c.revenue += n(r.total_paid); c.profit += n(r.net_profit);
    cat.set(k, c);
  }
  const daysIn = (month: string) => {
    const [y, m] = month.split("-").map(Number);
    const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    const last = end < asOf ? end : asOf;
    return Number(last.slice(8, 10));
  };
  const lastByCat = new Map<string, number>();
  const categories = [...cat.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((c) => {
      const perDay = c.scripts / daysIn(c.month);
      const prev = lastByCat.get(c.category);
      lastByCat.set(c.category, perDay);
      const change = prev != null ? pctChange(perDay, prev) : null;
      return { ...c, scripts_per_day: perDay, change_pct: change, flagged: change != null && Math.abs(change) > 15 };
    });

  /* 4 — outliers in the last 60 days */
  const outlierStart = addDays(asOf, -59);
  const flagged = rx
    .filter((r) => r.date_filled >= outlierStart)
    .map((r) => {
      const reason = n(r.net_profit) < 0 ? "Negative profit" : r.is_compound && n(r.acq_cost) === 0 && n(r.total_paid) > 100 ? "Zero cost (awaiting precheck?)" : null;
      return reason ? { ...r, reason } : null;
    })
    .filter((x): x is RxRow & { reason: string } => x !== null);
  const outliers = [
    ...flagged.filter((r) => r.reason !== "Negative profit").sort((a, b) => b.date_filled.localeCompare(a.date_filled)).slice(0, 15),
    ...flagged.filter((r) => r.reason === "Negative profit").sort((a, b) => n(a.net_profit) - n(b.net_profit)).slice(0, 35),
  ];

  /* plain-English summary — compare per-open-day rates, latest month is usually partial */
  const months = [...new Set(volume.map((v) => v.month))].sort();
  const cur = months[months.length - 1];
  const prev = months[months.length - 2];
  const rate = (m: string | undefined, kinds: Kind[]) => {
    if (!m) return null;
    const rows = volume.filter((v) => v.month === m && kinds.includes(v.kind));
    const byLoc = new Map<string, number>();
    rows.forEach((r) => byLoc.set(r.location, Math.max(byLoc.get(r.location) ?? 0, r.open_days)));
    const days = Math.max(0, ...byLoc.values());
    return days ? rows.reduce((a, r) => a + r.scripts, 0) / days : null;
  };
  const marginOf = (m: string | undefined) => {
    const rows = volume.filter((v) => v.month === m);
    const rev = rows.reduce((a, r) => a + r.revenue, 0);
    return rev ? (rows.reduce((a, r) => a + r.profit, 0) / rev) * 100 : null;
  };
  const curRate = rate(cur, ["retail", "compound"]), prevRate = rate(prev, ["retail", "compound"]);
  const curComp = rate(cur, ["compound"]), prevComp = rate(prev, ["compound"]);

  return {
    asOf,
    months,
    volume,
    growers,
    decliners,
    newPrescribers,
    categories,
    outliers,
    summary: {
      month: cur ?? null,
      prevMonth: prev ?? null,
      scriptsPerDay: curRate,
      scriptsChange: curRate != null && prevRate != null ? pctChange(curRate, prevRate) : null,
      compoundPerDay: curComp,
      compoundChange: curComp != null && prevComp != null ? pctChange(curComp, prevComp) : null,
      margin: marginOf(cur),
      marginPrev: marginOf(prev),
      newPrescribers: newPrescribers.length,
      decliners: decliners.length,
      mergedNames: prescribers.filter((p) => p.variants > 1).length,
      flagged: [
        ...volume.filter((v) => v.month === cur && v.flagged).map((v) => `${v.location} ${v.kind} ${v.change_pct! > 0 ? "up" : "down"} ${Math.abs(v.change_pct!).toFixed(0)}%/day vs 3-mo avg`),
        ...categories.filter((c) => c.month === cur && c.flagged).map((c) => `${c.category} ${c.change_pct! > 0 ? "up" : "down"} ${Math.abs(c.change_pct!).toFixed(0)}%`),
      ],
    },
  };
}

export type Growth = ReturnType<typeof computeGrowth>;
