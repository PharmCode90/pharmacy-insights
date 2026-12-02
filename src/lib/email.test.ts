import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { classifyAttachment, detectStore, guessKind, otcPeriod } from "./email/classify";
import { prepareAttachment } from "./email/ingest";
import { buildReportEmail, reportRange } from "./email/reports";
import { generateDemoData } from "@/demo/generate";

const toBuf = (rows: unknown[][]) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Sheet1");
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
};

/** Minimal Rx Analytics layout: title, 3 header rows, then 29-column data rows. */
function rxWorkbook(n = 5) {
  const rows: unknown[][] = [["Rx Analytics"], ["h"], ["h"], ["h"]];
  for (let i = 0; i < n; i++) {
    const r = Array(29).fill(null);
    r[0] = "11/0" + (i + 1) + "/2026"; r[1] = String(5000 + i); r[3] = i === 0 ? "Yes" : "No"; r[4] = "P1";
    r[9] = "Acme"; r[10] = "Standard"; r[12] = "610011"; r[14] = "Atorvastatin 20mg"; r[20] = 30; r[21] = 30;
    r[23] = 4.5; r[25] = 3; r[27] = 7.5; r[28] = "Smith, Jane MD";
    rows.push(r);
  }
  return toBuf(rows);
}
const otcWorkbook = () => toBuf([["Item Name", "Department", "Total Quantity", "Total Paid", "Total Preferred Cost"], ["Vitamin D3", "Vitamins", 10, 90, 50], ["Local Delivery", "Shipping", 3, 15, 0]]);

describe("store detection", () => {
  it("matches codes as whole tokens next to underscores", () => {
    expect(detectStore("MAIN_Rx_Analytics.xlsx", "")).toBe("Main Street");
    expect(detectStore("rx.xlsx", "Scheduled report - WEST")).toBe("Westside");
    expect(detectStore("DOMAIN_rx.xlsx", "")).toBeNull(); // "MAIN" inside a word doesn't count
    expect(guessKind("LD Retail analytics.xlsx", "")).toBe("otc");
  });
});

describe("report classification", () => {
  it("guesses by name, confirms by content", () => {
    expect(guessKind("WEST OTC Sales.xlsx", "")).toBe("otc");
    expect(guessKind("summary.pdf", "")).toBeNull();
    expect(classifyAttachment("report.xlsx", "Daily", rxWorkbook())).toBe("rx");
    expect(classifyAttachment("rx thing.xlsx", "", otcWorkbook())).toBe("otc"); // content wins over name
  });
  it("OTC period = month to date as of the day before arrival", () => {
    expect(otcPeriod("2026-11-15T13:00:00Z", "x.xlsx", "")).toEqual({ start: "2026-11-01", end: "2026-11-14" });
    expect(otcPeriod("2026-11-15T13:00:00Z", "OTC 10/01/2026-10/31/2026.xlsx", "")).toEqual({ start: "2026-10-01", end: "2026-10-31" });
  });
});

describe("prepareAttachment", () => {
  it("parses an emailed Rx report for the right store", () => {
    const p = prepareAttachment({ filename: "MAIN_Rx_Analytics.xlsx", subject: "", sender: "x@y.com", receivedAt: "2026-11-06T12:00:00Z", buf: rxWorkbook() });
    expect(p.status).toBe("ready");
    if (p.status !== "ready" || p.kind !== "rx") throw new Error("expected rx");
    expect(p.rows).toHaveLength(5);
    expect(p.rows.every((r) => r.location === "Main Street")).toBe(true);
    expect(p.rows[0].payer_tier).toBe("Compound");
    expect(p.period).toEqual({ start: "2026-11-01", end: "2026-11-05" });
  });
  it("skips files without a store code", () => {
    const p = prepareAttachment({ filename: "Rx_Analytics.xlsx", subject: "", sender: "", receivedAt: "2026-11-06T12:00:00Z", buf: rxWorkbook() });
    expect(p.status).toBe("skipped");
  });
});

describe("report emails", () => {
  it("ranges", () => {
    expect(reportRange("daily", "2026-12-02")).toMatchObject({ start: "2026-12-01", end: "2026-12-01" });
    expect(reportRange("weekly", "2026-12-07")).toMatchObject({ start: "2026-11-30", end: "2026-12-06" }); // Mon → prior Mon–Sun
    expect(reportRange("monthly", "2026-12-02")).toMatchObject({ start: "2026-11-01", end: "2026-11-30" });
  });
  it("monthly email has stores, growth and no patient identifiers", () => {
    const d = generateDemoData(["Main Street", "Westside"], "2026-12-02");
    const range = reportRange("monthly", "2026-12-02");
    const otc = d.otc.filter((o) => o.period_start === range.start);
    const e = buildReportEmail("monthly", { range, rx: d.rx, otc });
    expect(e.subject).toContain("Monthly report");
    expect(e.html).toContain("Main Street");
    expect(e.html).toContain("Growth &amp; compounding".replace("&amp;", "&"));
    expect(e.html).not.toMatch(/P\d{5}/); // demo patient IDs
    const rxNumbers = new Set(d.rx.slice(0, 2000).map((r) => r.rx_number));
    expect([...rxNumbers].some((n) => e.html.includes(`>${n}<`))).toBe(false);
  });
});
