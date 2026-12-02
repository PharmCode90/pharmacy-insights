import { describe, expect, it } from "vitest";
import { binReview, classifyTier, normalizePayerName } from "./parsers";
import { compoundKey, computeBatchPlanner, policyDispense } from "./analytics/batchPlanner";
import { prescriberKey, computeGrowth } from "./analytics/growth";
import { computeSummary } from "./analytics/summary";
import { computePl } from "./analytics/pl";
import { generateDemoData } from "@/demo/generate";

describe("payer tiers", () => {
  it("compound always wins", () => {
    expect(classifyTier({ is_compound: true, bin: "610011", payer_type_raw: "Standard" })).toBe("Compound");
  });
  it("in-house is decided by confirmed BIN", () => {
    expect(classifyTier({ is_compound: false, bin: "999999", payer_type_raw: "Standard", payer_name: "Anything" })).toBe("In-House");
    expect(classifyTier({ is_compound: false, bin: " 999999 ", payer_type_raw: "Standard" })).toBe("In-House");
    expect(classifyTier({ is_compound: false, bin: "610011", payer_type_raw: "Standard", payer_name: "House Plan" })).toBe("Commercial");
    expect(classifyTier({ is_compound: false, bin: null, payer_type_raw: "Cash" })).toBe("In-House");
  });
  it("handles PDF-wrapped payer types", () => {
    expect(classifyTier({ is_compound: false, bin: "1", payer_type_raw: "Medicare Par t D" })).toBe("Medicare Part D");
    expect(classifyTier({ is_compound: false, bin: "1", payer_type_raw: "Medicaid/ Welfare" })).toBe("Medicaid");
    expect(classifyTier({ is_compound: false, bin: "1", payer_type_raw: "Standar d" })).toBe("Commercial");
  });
  it("payer names are trimmed, not renamed", () => {
    expect(normalizePayerName("  loyalty   plan ")).toBe("loyalty plan");
  });
  it("BIN review lists every BIN with names, confirmed BINs first", () => {
    const base = { location: "A", date_filled: "2026-11-01", is_compound: false, is_generic: true, patient_id: null, payer_type_raw: "Standard", payer_tier: "Other" as const, drug_name: null, ndc: null, qty: 1, days_supply: 30, net_profit: 1, acq_cost: 1, total_paid: 2, margin_pct: 0.5, prescriber: null };
    const rows = [
      ...Array.from({ length: 5 }, (_, i) => ({ ...base, rx_number: `a${i}`, bin: "610011", payer_name: "Acme" })),
      ...Array.from({ length: 2 }, (_, i) => ({ ...base, rx_number: `b${i}`, bin: "999999", payer_name: i ? "House Plan" : "Club B" })),
    ];
    const r = binReview(rows);
    expect(r[0]).toMatchObject({ bin: "999999", inHouse: true, count: 2 });
    expect(r[0].names).toContain("House Plan");
    expect(r[1]).toMatchObject({ bin: "610011", inHouse: false, count: 5 });
  });
});

describe("compound keys (match Lovable planner rules)", () => {
  it("VCP = HRT cream; mg/mL = mg/gm; caps variants merge", () => {
    expect(compoundKey("CMP Bi-Est 2.5mg/mL VCP")).toBe(compoundKey("Bi-Est 2.5mg/gm HRT"));
    expect(compoundKey("Progesterone 100mg VegCaps")).toBe(compoundKey("*CMP Progesterone 100mg Caps"));
  });
  it("AG label ignored except T3/T4", () => {
    expect(compoundKey("Minoxidil 2.5mg AG Caps")).toBe(compoundKey("Minoxidil 2.5mg Caps"));
    expect(compoundKey("T3 5mcg AG Caps")).not.toBe(compoundKey("T3 5mcg Caps"));
  });
  it("VBC keeps its units", () => {
    expect(compoundKey("Testosterone 10mg/mL VBC")).toContain("mg/ml");
  });
  it("dispense policy", () => {
    expect(policyDispense(180, "x")).toBe(90);
    expect(policyDispense(90, "x")).toBe(30);
    expect(policyDispense(14, "x")).toBe(7);
    expect(policyDispense(90, "lipo")).toBe(90);
  });
});

describe("prescriber merge", () => {
  it("strips credentials and punctuation", () => {
    expect(prescriberKey("Smith, Jane MD")).toBe(prescriberKey("SMITH JANE, M.D."));
    expect(prescriberKey("Doe, John PA-C")).toBe(prescriberKey("Doe John"));
  });
});

describe("demo data end-to-end", () => {
  const asOf = "2026-12-02";
  const d = generateDemoData(["Main Street", "Westside"], asOf);
  it("produces sensible totals", () => {
    const s = computeSummary(d.rx, d.otc);
    expect(s.rxCount).toBeGreaterThan(40000);
    expect(s.totalMargin).toBeGreaterThan(10);
    expect(s.totalMargin).toBeLessThan(60);
    expect(s.tiers.map((t) => t.tier)).toContain("Compound");
  });
  it("growth finds the planted signals", () => {
    const g = computeGrowth(d.rx, asOf);
    expect(g.newPrescribers.some((p) => /calloway/i.test(p.label))).toBe(true);
    expect(g.growers.length).toBeGreaterThan(0);
    expect(g.decliners.length).toBeGreaterThan(0);
    expect(g.outliers.length).toBeGreaterThan(0);
  });
  it("planner returns batchable formulas within BUD", () => {
    const rows = computeBatchPlanner(d.rx, asOf);
    expect(rows.filter((r) => r.tier === "Batch").length).toBeGreaterThan(5);
    for (const r of rows) expect(r.batch_weeks * 7).toBeLessThanOrEqual(Math.max(0, r.bud_days - r.dispense_days));
  });
  it("P&L ignores non-operating opex", () => {
    const pl = computePl(d.rx, d.otc, d.labor, d.opex);
    const opexTotal = d.opex.filter((o) => o.category === "Operating Expense").reduce((a, o) => a + o.amount, 0);
    expect(pl.reduce((a, m) => a + m.opex, 0)).toBe(opexTotal);
  });
});
