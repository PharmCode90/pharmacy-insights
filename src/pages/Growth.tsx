import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CONFIG } from "@/config";
import { Badge, Card, Loading, Metric, Table } from "@/components/ui";
import { computeGrowth } from "@/lib/analytics/growth";
import { getRx } from "@/lib/data";
import { useAsync, useFilters } from "@/lib/filters";
import { int, money, monthLabel, pct, signedPct, today } from "@/lib/format";

const LINE_COLORS = ["#E8571A", "#2563eb", "#0f766e", "#7c3aed"];

export default function Growth() {
  const { location } = useFilters();
  // Growth always looks at the trailing 12 months, independent of the date picker.
  const asOf = today();
  const { data, error, loading } = useAsync(async () => {
    const d = new Date(`${asOf}T00:00:00Z`);
    const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 11, 1)).toISOString().slice(0, 10);
    return computeGrowth(await getRx({ start, end: asOf, location }), asOf);
  }, [location]);

  if (loading || !data) return <Loading error={error} />;
  const g = data;
  const s = g.summary;

  // Pivot volume into one row per month with a column per store × kind
  const stores = location ? [location] : CONFIG.locations;
  const chart = g.months.map((m) => {
    const row: Record<string, number | string> = { label: monthLabel(m) };
    for (const v of g.volume.filter((x) => x.month === m)) row[`${v.location} ${v.kind}`] = +v.per_day.toFixed(1);
    return row;
  });
  const seriesKeys = stores.flatMap((st) => [`${st} retail`, `${st} compound`]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Rx / open day" value={s.scriptsPerDay?.toFixed(1) ?? "—"} sub={`${signedPct(s.scriptsChange)} vs ${s.prevMonth ? monthLabel(s.prevMonth) : "prior"}`} tone={(s.scriptsChange ?? 0) >= 0 ? "good" : "bad"} />
        <Metric label="Compounds / open day" value={s.compoundPerDay?.toFixed(1) ?? "—"} sub={`${signedPct(s.compoundChange)} vs prior month`} tone={(s.compoundChange ?? 0) >= 0 ? "good" : "bad"} />
        <Metric label="Margin this month" value={pct(s.margin)} sub={`${pct(s.marginPrev)} last month`} />
        <Metric label="New prescribers" value={int(s.newPrescribers)} sub={`${int(s.decliners)} declining · ${int(s.mergedNames)} names merged`} />
      </div>

      {s.flagged.length > 0 && (
        <Card title="What moved this month" subtitle="Per-day rates, so a partial month compares fairly">
          <ul className="flex flex-wrap gap-2">
            {s.flagged.map((f) => <li key={f}><Badge tone={/ up /.test(f) ? "good" : "bad"}>{f}</Badge></li>)}
          </ul>
        </Card>
      )}

      <Card title="Volume per open day" subtitle="Flags move more than 10% from the store's own 3-month average">
        <div className="h-64">
          <ResponsiveContainer>
            <LineChart data={chart} margin={{ left: -15, right: 8 }}>
              <CartesianGrid vertical={false} stroke="#eef0f3" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {seriesKeys.map((k, i) => (
                <Line key={k} dataKey={k} stroke={LINE_COLORS[Math.floor(i / 2) % LINE_COLORS.length]} strokeDasharray={k.endsWith("compound") ? "5 3" : undefined} dot={false} strokeWidth={2} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Growing prescribers" subtitle="Last 90 days vs the 90 before">
          <Table rows={g.growers} max={12} cols={[
            { key: "n", label: "Prescriber", render: (p) => <>{p.label}{p.variants > 1 && <span className="ml-1 text-xs text-muted">({p.variants} spellings)</span>}</> },
            { key: "r", label: "Recent", align: "right", render: (p) => int(p.recent) },
            { key: "p", label: "Prior", align: "right", render: (p) => int(p.prior) },
            { key: "c", label: "Change", align: "right", render: (p) => <span className="text-good">{signedPct(p.change_pct)}</span> },
          ]} />
        </Card>
        <Card title="Declining prescribers" subtitle="20+ lifetime Rx, down more than 40%">
          <Table rows={g.decliners} max={12} empty="No big declines" cols={[
            { key: "n", label: "Prescriber", render: (p) => p.label },
            { key: "r", label: "Recent", align: "right", render: (p) => int(p.recent) },
            { key: "p", label: "Prior", align: "right", render: (p) => int(p.prior) },
            { key: "c", label: "Change", align: "right", render: (p) => <span className="text-bad">{signedPct(p.change_pct)}</span> },
          ]} />
        </Card>
      </div>

      <Card title="New referrals" subtitle="First fill in the last 60 days">
        <Table rows={g.newPrescribers} max={15} empty="No new prescribers" cols={[
          { key: "n", label: "Prescriber", render: (p) => p.label },
          { key: "f", label: "First fill", render: (p) => p.first_fill },
          { key: "r", label: "Rx", align: "right", render: (p) => int(p.recent) },
          { key: "c", label: "Compounds", align: "right", render: (p) => int(p.recentCompound) },
          { key: "pt", label: "Patients", align: "right", render: (p) => int(p.patients) },
          { key: "v", label: "Revenue", align: "right", render: (p) => money(p.recentRevenue) },
        ]} />
      </Card>

      <Card title="Compounding categories" subtitle="Latest month, Rx per calendar day vs prior month">
        <Table
          rows={g.categories.filter((c) => c.month === s.month).sort((a, b) => b.profit - a.profit)}
          cols={[
            { key: "c", label: "Category", render: (c) => c.category },
            { key: "s", label: "Rx", align: "right", render: (c) => int(c.scripts) },
            { key: "d", label: "Per day", align: "right", render: (c) => c.scripts_per_day.toFixed(1) },
            { key: "x", label: "Change", align: "right", render: (c) => <span className={c.flagged ? ((c.change_pct ?? 0) > 0 ? "text-good" : "text-bad") : ""}>{signedPct(c.change_pct)}</span> },
            { key: "p", label: "Profit", align: "right", render: (c) => money(c.profit) },
          ]}
        />
      </Card>

      <Card title="Outlier feed" subtitle="Last 60 days — negative claims and compounds still at $0 cost (usually waiting on pharmacist precheck)">
        <Table rows={g.outliers} max={20} cols={[
          { key: "d", label: "Date", render: (r) => r.date_filled },
          { key: "l", label: "Store", render: (r) => r.location },
          { key: "x", label: "Rx #", render: (r) => r.rx_number },
          { key: "g", label: "Drug", render: (r) => <span className="line-clamp-1">{r.drug_name}</span> },
          { key: "p", label: "Payer", render: (r) => r.payer_name },
          { key: "n", label: "Profit", align: "right", render: (r) => <span className={(r.net_profit ?? 0) < 0 ? "text-bad" : ""}>{money(r.net_profit ?? 0, 2)}</span> },
          { key: "r", label: "Why", render: (r) => <Badge tone={r.reason.startsWith("Neg") ? "bad" : "neutral"}>{r.reason}</Badge> },
        ]} />
      </Card>
    </div>
  );
}
