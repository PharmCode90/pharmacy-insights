// Scheduled report emails. Aggregates only — no patient IDs or Rx numbers ever go in an email.
import type { SupabaseClient } from "@supabase/supabase-js";
import { CONFIG } from "../../config";
import { computeGrowth, type Growth } from "../analytics/growth";
import { computeSummary, type Summary } from "../analytics/summary";
import { money, pct, signedPct, int, monthLabel } from "../format";
import type { OtcRow, RxRow } from "../types";

export type ReportKind = "daily" | "weekly" | "monthly";

const penv = (k: string) => (typeof process !== "undefined" ? process.env[k] : undefined);

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Today's date in the pharmacy's time zone. */
export function localToday(now = new Date()): string {
  return iso(new Date(now.toLocaleString("en-US", { timeZone: penv("REPORT_TIMEZONE") || "America/Chicago" })));
}

/** daily = yesterday; weekly = last Mon–Sun; monthly = last calendar month. */
export function reportRange(kind: ReportKind, today: string): { start: string; end: string; label: string } {
  const t = new Date(`${today}T12:00:00`);
  if (kind === "daily") {
    const y = new Date(t); y.setDate(y.getDate() - 1);
    return { start: iso(y), end: iso(y), label: y.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }) };
  }
  if (kind === "weekly") {
    const end = new Date(t); end.setDate(end.getDate() - (((end.getDay() + 6) % 7) + 1)); // last Sunday
    const start = new Date(end); start.setDate(start.getDate() - 6);
    return { start: iso(start), end: iso(end), label: `Week of ${start.toLocaleDateString("en-US", { month: "short", day: "numeric" })}` };
  }
  const start = new Date(t.getFullYear(), t.getMonth() - 1, 1);
  const end = new Date(t.getFullYear(), t.getMonth(), 0);
  return { start: iso(start), end: iso(end), label: monthLabel(iso(start).slice(0, 7)) };
}

async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

export async function loadReportData(db: SupabaseClient, kind: ReportKind, today: string) {
  const range = reportRange(kind, today);
  const growthStart = kind === "monthly"
    ? iso(new Date(new Date(`${range.end}T12:00:00`).getFullYear(), new Date(`${range.end}T12:00:00`).getMonth() - 11, 1))
    : range.start;
  const rx = await fetchAll<RxRow>((f, t) =>
    db.from("rx_transactions").select("location,date_filled,rx_number,is_compound,is_generic,patient_id,payer_name,payer_type_raw,payer_tier,bin,drug_name,ndc,qty,days_supply,net_profit,acq_cost,total_paid,margin_pct,prescriber,is_reversed")
      .gte("date_filled", growthStart).lte("date_filled", range.end).range(f, t) as never);
  const otc = await fetchAll<OtcRow>((f, t) =>
    db.from("otc_transactions").select("*").gte("period_start", range.start.slice(0, 8) + "01").lte("period_end", range.end).range(f, t) as never);
  return { range, rx, otc };
}

export interface ReportEmail { subject: string; html: string; text: string }

export function buildReportEmail(kind: ReportKind, data: Awaited<ReturnType<typeof loadReportData>>): ReportEmail {
  const { range, rx, otc } = data;
  const inRange = rx.filter((r) => r.date_filled >= range.start && r.date_filled <= range.end);
  // OTC reports are monthly; only include them in the monthly email to avoid partial-period noise.
  const otcInRange = kind === "monthly" ? otc : [];
  const all = computeSummary(inRange, otcInRange);
  const stores = CONFIG.locations.map((loc) => ({
    loc,
    s: computeSummary(inRange.filter((r) => r.location === loc), otcInRange.filter((o) => o.location === loc)),
  }));
  const pendingPrecheck = inRange.filter((r) => r.is_compound && !Number(r.acq_cost) && Number(r.total_paid) > 0 && r.is_reversed !== true).length;
  const growth: Growth | null = kind === "monthly" ? computeGrowth(rx, range.end) : null;

  const title = { daily: "Daily snapshot", weekly: "Weekly summary", monthly: "Monthly report" }[kind];
  const subject = `${CONFIG.pharmacyName} · ${title} · ${range.label}`;
  const brand = CONFIG.brandColor;

  const kpi = (label: string, value: string, sub = "") =>
    `<td style="padding:10px 12px;border:1px solid #e5e7eb;border-radius:8px;vertical-align:top"><div style="font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:.04em">${label}</div><div style="font-size:20px;font-weight:600;margin-top:2px">${value}</div><div style="font-size:12px;color:#6b7280">${sub}</div></td>`;
  const table = (head: string[], rows: string[][]) =>
    `<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:13px;margin:6px 0 18px">` +
    `<tr>${head.map((h, i) => `<th style="text-align:${i ? "right" : "left"};padding:6px 4px;border-bottom:1px solid #e5e7eb;color:#6b7280;font-weight:500">${h}</th>`).join("")}</tr>` +
    rows.map((r) => `<tr>${r.map((c, i) => `<td style="text-align:${i ? "right" : "left"};padding:6px 4px;border-bottom:1px solid #f1f3f5">${c}</td>`).join("")}</tr>`).join("") +
    `</table>`;
  const h2 = (t: string) => `<h2 style="font-size:14px;margin:18px 0 4px">${t}</h2>`;

  const storeRows = (s: Summary, name: string) => [name, int(s.rxCount), money(s.totalRevenue), money(s.totalProfit), pct(s.totalMargin), int(s.compoundCount), pct(s.negPct)];

  let body =
    `<table cellspacing="8" style="width:100%;margin:0 -8px"><tr>` +
    kpi("Gross profit", money(all.totalProfit), `${pct(all.totalMargin)} margin`) +
    kpi("Rx filled", int(all.rxCount), `${int(all.compoundCount)} compounds`) +
    kpi("Non-PBM profit", pct(all.nonPbmShare, 0), money(all.nonPbmProfit)) +
    `</tr></table>` +
    h2("By store") +
    table(["Store", "Rx", "Revenue", "Profit", "Margin", "Cmpd", "Neg Rx"], [...stores.map((x) => storeRows(x.s, x.loc)), storeRows(all, "<b>Total</b>")]) +
    h2("Payer tiers") +
    table(["Tier", "Rx", "Profit", "Margin", "Negative"], all.tiers.map((t) => [t.tier, int(t.count), money(t.profit), pct(t.margin), int(t.neg)]));

  if (kind !== "daily") {
    body += h2("Payers to watch") + table(["Payer", "Rx", "Margin", "Negative %"],
      all.payers.filter((p) => p.count >= 10).sort((a, b) => b.negPct - a.negPct).slice(0, 5).map((p) => [p.payer, int(p.count), pct(p.margin), pct(p.negPct)]));
    body += h2("Top compounds") + table(["Formula", "Rx", "Profit"], all.topCompounds.slice(0, 8).map((c) => [c.drug, int(c.count), money(c.profit)]));
  }

  if (growth) {
    const g = growth.summary;
    body += h2("Growth & compounding") +
      `<p style="font-size:13px;margin:4px 0">Rx per open day ${g.scriptsPerDay?.toFixed(1) ?? "—"} (${signedPct(g.scriptsChange)} vs prior month) · compounds per open day ${g.compoundPerDay?.toFixed(1) ?? "—"} (${signedPct(g.compoundChange)}) · ${int(g.newPrescribers)} new prescriber${g.newPrescribers === 1 ? "" : "s"} · ${int(g.decliners)} declining.</p>` +
      (g.flagged.length ? `<ul style="font-size:13px;margin:4px 0 12px;padding-left:18px">${g.flagged.map((f) => `<li>${f}</li>`).join("")}</ul>` : "") +
      (growth.newPrescribers.length ? table(["New referral", "First fill", "Rx", "Compounds"], growth.newPrescribers.slice(0, 8).map((p) => [p.label, p.first_fill, int(p.recent), int(p.recentCompound)])) : "") +
      (growth.decliners.length ? table(["Declining prescriber", "Last 90d", "Prior 90d", "Change"], growth.decliners.slice(0, 8).map((p) => [p.label, int(p.recent), int(p.prior), signedPct(p.change_pct)])) : "");
  }

  const note = pendingPrecheck
    ? `<p style="font-size:12px;color:#92400e;background:#fffbeb;padding:8px 10px;border-radius:6px">${int(pendingPrecheck)} compound${pendingPrecheck === 1 ? "" : "s"} still show $0 cost (awaiting pharmacist precheck) — profit is overstated until the next report.</p>`
    : "";
  const appUrl = penv("APP_URL") ? `<p style="font-size:12px"><a href="${penv("APP_URL")}" style="color:${brand}">Open the dashboard</a></p>` : "";

  const html = `<!doctype html><html><body style="margin:0;background:#f6f7f9;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#1f2933">
<div style="max-width:640px;margin:0 auto;padding:20px">
<div style="background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:20px">
<div style="font-size:10px;letter-spacing:.18em;text-transform:uppercase;color:#6b7280">${CONFIG.pharmacyName}</div>
<h1 style="font-size:18px;margin:2px 0 4px">${title}</h1>
<div style="font-size:13px;color:#6b7280;margin-bottom:12px;border-bottom:3px solid ${brand};padding-bottom:10px">${range.label} · ${range.start === range.end ? range.start : `${range.start} – ${range.end}`}</div>
${note}${body}${appUrl}
</div>
<p style="font-size:11px;color:#9ca3af;text-align:center">Aggregates only. Sent by Pharmacy Insights.</p>
</div></body></html>`;

  const text = [
    `${CONFIG.pharmacyName} — ${title} — ${range.label}`,
    `Gross profit ${money(all.totalProfit)} (${pct(all.totalMargin)}), ${int(all.rxCount)} Rx, ${int(all.compoundCount)} compounds, non-PBM ${pct(all.nonPbmShare, 0)}`,
    ...stores.map((x) => `${x.loc}: ${int(x.s.rxCount)} Rx, profit ${money(x.s.totalProfit)}, margin ${pct(x.s.totalMargin)}`),
    pendingPrecheck ? `${pendingPrecheck} compounds awaiting precheck ($0 cost).` : "",
  ].filter(Boolean).join("\n");

  return { subject, html, text };
}
