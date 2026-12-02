import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, Loading, Metric, Table, Badge } from "@/components/ui";
import { computeSummary } from "@/lib/analytics/summary";
import { getOtc, getRx } from "@/lib/data";
import { useAsync, useFilters } from "@/lib/filters";
import { compactMoney, int, money, monthLabel, pct } from "@/lib/format";

export const TIER_COLORS: Record<string, string> = {
  Compound: "#E8571A",
  "In-House": "#0f766e",
  Commercial: "#2563eb",
  "Medicare Part D": "#7c3aed",
  Medicaid: "#ca8a04",
  Other: "#9ca3af",
};

export default function Dashboard() {
  const { range } = useFilters();
  const { data, error, loading } = useAsync(async () => {
    const [rx, otc] = await Promise.all([getRx(range), getOtc(range)]);
    return computeSummary(rx, otc);
  }, [range.start, range.end, range.location]);

  if (loading || !data) return <Loading error={error} />;
  const s = data;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Metric label="Revenue" value={compactMoney(s.totalRevenue)} sub={`Rx ${compactMoney(s.rxRevenue)} · OTC ${compactMoney(s.otcRevenue)}`} />
        <Metric label="Gross profit" value={compactMoney(s.totalProfit)} sub={`${pct(s.totalMargin)} margin`} />
        <Metric label="Rx filled" value={int(s.rxCount)} sub={`${pct(s.rxMargin)} Rx margin`} />
        <Metric label="Compound profit" value={compactMoney(s.compoundProfit)} sub={`${int(s.compoundCount)} Rx · ${pct(s.compoundMargin, 0)} margin`} />
        <Metric label="Non-PBM profit" value={pct(s.nonPbmShare, 0)} sub={compactMoney(s.nonPbmProfit)} tone="good" />
        <Metric label="Negative Rx" value={int(s.negCount)} sub={`${pct(s.negPct)} of claims`} tone={s.negPct > 5 ? "bad" : undefined} />
      </div>

      <Card title="Gross profit by month" subtitle="Rx and OTC, after cost of goods">
        <div className="h-64">
          <ResponsiveContainer>
            <BarChart data={s.monthly.map((m) => ({ ...m, label: monthLabel(m.month) }))} margin={{ left: -10, right: 8 }}>
              <CartesianGrid vertical={false} stroke="#eef0f3" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis tickFormatter={compactMoney} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip formatter={(v) => money(Number(v))} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="compoundProfit" name="Compound" stackId="a" fill={TIER_COLORS.Compound} />
              <Bar dataKey={(m: typeof s.monthly[number]) => m.rxProfit - m.compoundProfit} name="Retail Rx" stackId="a" fill="#475569" />
              <Bar dataKey="otcProfit" name="OTC" stackId="a" fill="#94a3b8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Payer tiers" subtitle="Compound first; in-house BIN and cash next; then PBM tiers">
          <Table
            rows={s.tiers}
            cols={[
              { key: "t", label: "Tier", render: (t) => <span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{ background: TIER_COLORS[t.tier] }} />{t.tier}</span> },
              { key: "c", label: "Rx", align: "right", render: (t) => int(t.count) },
              { key: "r", label: "Revenue", align: "right", render: (t) => money(t.revenue) },
              { key: "p", label: "Profit", align: "right", render: (t) => money(t.profit) },
              { key: "m", label: "Margin", align: "right", render: (t) => pct(t.margin) },
              { key: "n", label: "Neg", align: "right", render: (t) => (t.neg ? <span className="text-bad">{int(t.neg)}</span> : "0") },
            ]}
          />
        </Card>
        <Card title="Top compounds" subtitle="By gross profit">
          <Table
            rows={s.topCompounds}
            max={10}
            cols={[
              { key: "d", label: "Formula", render: (c) => <span className="line-clamp-1">{c.drug}</span> },
              { key: "c", label: "Rx", align: "right", render: (c) => int(c.count) },
              { key: "p", label: "Profit", align: "right", render: (c) => money(c.profit) },
              { key: "m", label: "Margin", align: "right", render: (c) => pct(c.margin, 0) },
            ]}
          />
        </Card>
      </div>

      <Card title="Payers" subtitle="Watch high negative-claim rates and thin margins">
        <Table
          rows={s.payers}
          max={15}
          cols={[
            { key: "n", label: "Payer", render: (p) => p.payer },
            { key: "t", label: "Tier", render: (p) => <Badge>{p.tier}</Badge> },
            { key: "c", label: "Rx", align: "right", render: (p) => int(p.count) },
            { key: "p", label: "Profit", align: "right", render: (p) => money(p.profit) },
            { key: "m", label: "Margin", align: "right", render: (p) => pct(p.margin) },
            { key: "g", label: "Negative", align: "right", render: (p) => <span className={p.negPct > 10 ? "font-medium text-bad" : ""}>{pct(p.negPct)}</span> },
          ]}
        />
      </Card>
    </div>
  );
}
