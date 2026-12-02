// Deterministic synthetic pharmacy data. No real patients, prescribers or claims.
import type { LaborRow, OpexRow, OtcRow, PayerTier, RxRow } from "@/lib/types";

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RETAIL = [
  { drug: "Atorvastatin 20mg Tab", cost: 3, generic: true },
  { drug: "Lisinopril 10mg Tab", cost: 2, generic: true },
  { drug: "Metformin ER 500mg Tab", cost: 4, generic: true },
  { drug: "Amlodipine 5mg Tab", cost: 2, generic: true },
  { drug: "Sertraline 50mg Tab", cost: 3, generic: true },
  { drug: "Levothyroxine 75mcg Tab", cost: 6, generic: true },
  { drug: "Omeprazole 20mg Cap", cost: 4, generic: true },
  { drug: "Gabapentin 300mg Cap", cost: 5, generic: true },
  { drug: "Amoxicillin 500mg Cap", cost: 4, generic: true },
  { drug: "Losartan 50mg Tab", cost: 3, generic: true },
  { drug: "Eliquis 5mg Tab", cost: 520, generic: false },
  { drug: "Jardiance 10mg Tab", cost: 560, generic: false },
  { drug: "Trulicity 1.5mg Pen", cost: 900, generic: false },
  { drug: "Symbicort 160/4.5 Inhaler", cost: 310, generic: false },
];

const COMPOUNDS = [
  { drug: "CMP Bi-Est 80/20 2.5mg/gm VCP Cream", qty: 30, ds: 30, cost: 18, price: 75 },
  { drug: "CMP Progesterone 100mg Caps", qty: 30, ds: 30, cost: 9, price: 45 },
  { drug: "CMP Progesterone 200mg Caps", qty: 30, ds: 30, cost: 12, price: 50 },
  { drug: "CMP Testosterone 10mg/gm VCP Cream", qty: 30, ds: 30, cost: 15, price: 70 },
  { drug: "CMP Naltrexone (LDN) 4.5mg Caps", qty: 30, ds: 30, cost: 6, price: 40 },
  { drug: "CMP Liothyronine (T3) 5mcg SR AG Caps", qty: 60, ds: 30, cost: 10, price: 55 },
  { drug: "CMP Ketoprofen 10% / Lidocaine 5% Gel", qty: 120, ds: 30, cost: 22, price: 95 },
  { drug: "CMP Tretinoin 0.05% / Hydroquinone 4% Cream", qty: 30, ds: 60, cost: 14, price: 85 },
  { drug: "CMP Minoxidil 2.5mg Caps", qty: 30, ds: 30, cost: 7, price: 38 },
  { drug: "CMP Omeprazole 2mg/mL Suspension", qty: 150, ds: 30, cost: 11, price: 48 },
  { drug: "CMP Estriol 1mg/gm Vaginal Cream", qty: 30, ds: 30, cost: 10, price: 55 },
  { drug: "CMP DHEA 25mg Troche", qty: 30, ds: 30, cost: 8, price: 42 },
  // long tail — some batchable, many make-to-order
  { drug: "CMP Bi-Est 50/50 1mg/gm VCP Cream", qty: 30, ds: 30, cost: 14, price: 70, w: 0.35 },
  { drug: "CMP Testosterone 2mg/gm VCP Cream", qty: 30, ds: 30, cost: 12, price: 65, w: 0.3 },
  { drug: "CMP Levothyroxine (T4) 50mcg AG Caps", qty: 30, ds: 30, cost: 9, price: 45, w: 0.25 },
  { drug: "CMP Sildenafil 20mg Troche", qty: 10, ds: 30, cost: 8, price: 60, w: 0.2 },
  { drug: "CMP Lansoprazole 3mg/mL Suspension", qty: 100, ds: 30, cost: 10, price: 45, w: 0.15 },
  { drug: "CMP Gabapentin 6% / Baclofen 2% Cream", qty: 120, ds: 30, cost: 20, price: 90, w: 0.12 },
  { drug: "CMP Metronidazole 1% Cream", qty: 30, ds: 30, cost: 9, price: 48, w: 0.08 },
  { drug: "CMP Tetracaine 2% Popsicle", qty: 12, ds: 7, cost: 6, price: 40, w: 0.06 },
  { drug: "CMP Methylcobalamin 5mg/mL Nasal Spray", qty: 15, ds: 30, cost: 12, price: 60, w: 0.05 },
  { drug: "CMP Ketamine 10% Cream", qty: 60, ds: 30, cost: 25, price: 110, w: 0.04 },
  { drug: "CMP Progesterone 50mg/mL Anhydrous Oil", qty: 10, ds: 30, cost: 15, price: 70, w: 0.04 },
  { drug: "CMP Fluorouracil 5% / Tretinoin Cream", qty: 30, ds: 30, cost: 18, price: 95, w: 0.03 },
].map((c) => ({ w: 1, ...c }));

const PAYERS: { name: string; type: string; bin: string; tier: Exclude<PayerTier, "Compound">; w: number; markup: [number, number]; negRate: number }[] = [
  { name: "Acme Health Commercial", type: "Standard", bin: "610011", tier: "Commercial", w: 22, markup: [1.1, 1.4], negRate: 0.03 },
  { name: "Summit PPO", type: "Standard", bin: "004336", tier: "Commercial", w: 14, markup: [1.08, 1.3], negRate: 0.05 },
  { name: "Heartland Part D", type: "Medicare Part D", bin: "015581", tier: "Medicare Part D", w: 20, markup: [1.0, 1.15], negRate: 0.12 },
  { name: "Prairie Rx PDP", type: "Medicare Part D", bin: "610502", tier: "Medicare Part D", w: 12, markup: [0.98, 1.12], negRate: 0.16 },
  { name: "State Medicaid FFS", type: "Medicaid/Welfare", bin: "610084", tier: "Medicaid", w: 14, markup: [1.05, 1.25], negRate: 0.04 },
  { name: "House Plan", type: "Cash", bin: "999999", tier: "In-House", w: 10, markup: [1.6, 2.6], negRate: 0 },
  { name: "Cash", type: "Cash", bin: "", tier: "In-House", w: 8, markup: [1.8, 3.0], negRate: 0 },
];

const FIRST = ["Avery", "Jordan", "Morgan", "Casey", "Riley", "Quinn", "Harper", "Rowan", "Emerson", "Sawyer", "Logan", "Parker", "Reese", "Blake", "Hayden", "Drew"];
const LAST = ["Holloway", "Pruitt", "Vance", "Whitaker", "Lindqvist", "Marsh", "Okafor", "Delgado", "Brennan", "Castellano", "Thorne", "Abernathy", "Kowalski", "Ferris", "Nakamura", "Ashby"];
const CRED = ["MD", "DO", "NP", "PA-C", "MD", "NP"];

const iso = (d: Date) => d.toISOString().slice(0, 10);

export function generateDemoData(locations: string[], asOf = iso(new Date()), months = 13) {
  const rand = rng(20261202);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const weighted = <T extends { w: number }>(xs: T[]) => {
    const total = xs.reduce((a, x) => a + x.w, 0);
    let r = rand() * total;
    for (const x of xs) if ((r -= x.w) <= 0) return x;
    return xs[0];
  };
  const prescribers = Array.from({ length: 40 }, (_, i) => `${LAST[i % LAST.length]}, ${FIRST[(i * 7) % FIRST.length]} ${CRED[i % CRED.length]}`);
  // Name variants to exercise prescriber merging
  const variant = (p: string) => (rand() < 0.15 ? p.toUpperCase().replace(/ (MD|DO|NP|PA-C)$/, ", $1") : p);
  const risingDoc = prescribers[3];
  const fallingDoc = prescribers[8];
  const newDoc = "Calloway, Sloane NP";

  const end = new Date(`${asOf}T00:00:00Z`);
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - months + 1, 1));
  const totalDays = Math.round((end.getTime() - start.getTime()) / 86400000);

  const rx: RxRow[] = [];
  let rxSeq = 100000;
  locations.forEach((location, li) => {
    const baseDaily = li === 0 ? 95 : 65;
    const compoundShare = li === 0 ? 0.12 : 0.2;
    for (let d = 0; d <= totalDays; d++) {
      const day = new Date(start.getTime() + d * 86400000);
      const dow = day.getUTCDay();
      if (dow === 0) continue; // closed Sundays
      const date = iso(day);
      const progress = d / totalDays;
      const daily = Math.round(baseDaily * (dow === 6 ? 0.45 : 1) * (0.9 + rand() * 0.2) * (1 + progress * 0.08));
      const daysAgo = totalDays - d;
      for (let i = 0; i < daily; i++) {
        const isCompound = rand() < compoundShare * (1 + progress * 0.35);
        let prescriber = pick(prescribers);
        if (isCompound && rand() < 0.08 * progress * 2) prescriber = risingDoc;
        if (prescriber === fallingDoc && progress > 0.72 && rand() < 0.9) prescriber = pick(prescribers.slice(10));
        if (isCompound && daysAgo < 45 && rand() < 0.06) prescriber = newDoc;
        const patient = `P${String(Math.floor(rand() * 6000) + li * 6000).padStart(5, "0")}`;
        if (isCompound) {
          const c = weighted(COMPOUNDS);
          const pendingPrecheck = daysAgo < 2 && rand() < 0.6;
          const qty = rand() < 0.75 ? c.qty : c.qty * 2;
          const mult = qty / c.qty;
          const paid = +(c.price * mult * (0.9 + rand() * 0.25)).toFixed(2);
          const cost = pendingPrecheck ? 0 : +(c.cost * mult * (0.85 + rand() * 0.3)).toFixed(2);
          const payer = rand() < 0.85 ? PAYERS[6] : weighted(PAYERS.slice(0, 2));
          rx.push({
            location, date_filled: date, rx_number: String(rxSeq++), is_compound: true, is_generic: false,
            patient_id: patient, payer_name: payer.name, payer_type_raw: payer.type, payer_tier: "Compound",
            bin: payer.bin || null, drug_name: c.drug, ndc: null, qty, days_supply: c.ds * mult,
            net_profit: +(paid - cost).toFixed(2), acq_cost: cost, total_paid: paid,
            margin_pct: paid ? (paid - cost) / paid : null, prescriber: variant(prescriber),
          });
        } else {
          const payer = weighted(PAYERS);
          // Cash / house plan is almost all generics
          const drug = payer.tier !== "In-House" && rand() < 0.12 ? pick(RETAIL.filter((x) => !x.generic)) : pick(RETAIL.filter((x) => x.generic));
          const ds = rand() < 0.7 ? 30 : 90;
          const cost = +(drug.cost * (ds / 30) * (0.9 + rand() * 0.2)).toFixed(2);
          const fee = drug.generic ? 8 + rand() * 6 : 0;
          let paid = cost * (payer.markup[0] + rand() * (payer.markup[1] - payer.markup[0])) + fee;
          if (rand() < payer.negRate) paid = cost * (0.82 + rand() * 0.15);
          paid = +paid.toFixed(2);
          rx.push({
            location, date_filled: date, rx_number: String(rxSeq++), is_compound: false, is_generic: drug.generic,
            patient_id: patient, payer_name: payer.name, payer_type_raw: payer.type, payer_tier: payer.tier,
            bin: payer.bin || null, drug_name: drug.drug, ndc: null, qty: ds, days_supply: ds,
            net_profit: +(paid - cost).toFixed(2), acq_cost: cost, total_paid: paid,
            margin_pct: paid ? (paid - cost) / paid : null, prescriber: variant(prescriber),
          });
        }
      }
    }
  });

  const OTC = [
    ["Vitamin D3 5000 IU", "Vitamins", 9, 0.45], ["Magnesium Glycinate", "Vitamins", 14, 0.5], ["Probiotic 30B", "Supplements", 22, 0.5],
    ["Fish Oil 1200mg", "Supplements", 16, 0.4], ["Allergy Relief 24hr", "OTC Medicine", 12, 0.35], ["Pain Relief Cream", "OTC Medicine", 10, 0.3],
    ["Reading Glasses", "General", 15, 0.6], ["Greeting Card", "Gifts", 5, 0.55], ["Compression Socks", "DME", 25, 0.45], ["Local Delivery", "Shipping", 5, 1],
  ] as const;
  const otc: OtcRow[] = [];
  const labor: LaborRow[] = [];
  const opex: OpexRow[] = [];
  for (let m = 0; m < months; m++) {
    const ms = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + m, 1));
    const me = new Date(Date.UTC(ms.getUTCFullYear(), ms.getUTCMonth() + 1, 0));
    const period_start = iso(ms);
    const period_end = iso(me < end ? me : end);
    locations.forEach((location, li) => {
      const scale = li === 0 ? 1 : 0.6;
      for (const [item, dept, price, margin] of OTC) {
        const qty = Math.round((40 + rand() * 80) * scale);
        const revenue = +(qty * price).toFixed(2);
        const missingCost = item === "Greeting Card";
        const cost = missingCost ? 0 : +(revenue * (1 - margin) * (0.95 + rand() * 0.1)).toFixed(2);
        const zeroMargin = 0.4;
        const profit = missingCost ? +(revenue * zeroMargin).toFixed(2) : +(revenue - cost).toFixed(2);
        otc.push({
          location, period_start, period_end, item_name: item, department: dept, brand: "Other", qty, revenue,
          cost: missingCost ? revenue - profit : cost, profit, margin_pct: revenue ? (profit / revenue) * 100 : null,
          is_adjusted: missingCost, adjustment_reason: missingCost ? "Assumed 40% margin (cost missing)" : null,
          is_shipping: dept === "Shipping",
        });
      }
      labor.push({
        location, month: period_start,
        pharmacist_wages: Math.round((li === 0 ? 30000 : 20000) * (0.97 + rand() * 0.06)),
        technician_wages: Math.round((li === 0 ? 18000 : 11000) * (0.97 + rand() * 0.06)),
        benefits_taxes: Math.round((li === 0 ? 7000 : 4500) * (0.95 + rand() * 0.1)),
        other_labor: Math.round(1500 * rand()),
      });
      for (const [cat, amt] of [["Operating Expense", li === 0 ? 21000 : 14000], ["Owner Draw", 8000]] as const) {
        opex.push({ location, month: period_start, category: cat, amount: Math.round(amt * (0.93 + rand() * 0.14)) });
      }
    });
  }
  return { rx, otc, labor, opex };
}
