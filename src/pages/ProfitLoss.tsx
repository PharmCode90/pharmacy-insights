import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Link } from "react-router-dom";
import { Card, Loading, Metric, Table } from "@/components/ui";
import { computePl } from "@/lib/analytics/pl";
import { getCosts, getOtc, getRx } from "@/lib/data";
import { useAsync, useFilters } from "@/lib/filters";
import { compactMoney, money, monthLabel, pct, today } from "@/lib/format";

export default function ProfitLoss() {
  const { range } = useFilters();
  const { data, error, loading } = useAsync(async () => {
    const [rx, otc, costs] = await Promise.all([getRx(range), getOtc(range), getCosts(range)]);
    return computePl(rx, otc, costs.labor, costs.opex, range.end);
  }, [range.start, range.end, range.location]);

  if (loading || !data) return <Loading error={error} />;
  const t = data.reduce(
    (a, m) => ({ rev: a.rev + m.rxRevenue + m.otcRevenue, gp: a.gp + m.grossProfit, labor: a.labor + m.labor, opex: a.opex + m.opex, net: a.net + m.net }),
    { rev: 0, gp: 0, labor: 0, opex: 0, net: 0 },
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Metric label="Revenue" value={compactMoney(t.rev)} />
        <Metric label="Gross profit" value={compactMoney(t.gp)} sub={pct((t.gp / t.rev) * 100)} />
        <Metric label="Labor" value={compactMoney(t.labor)} sub={`${pct((t.labor / t.gp) * 100, 0)} of GP`} />
        <Metric label="Operating exp." value={compactMoney(t.opex)} sub="category = Operating Expense" />
        <Metric label="Net" value={compactMoney(t.net)} sub={pct((t.net / t.rev) * 100)} tone={t.net >= 0 ? "good" : "bad"} />
      </div>
      {data.some((m) => m.month < today().slice(0, 7) && m.labor === 0 && m.opex === 0) && (
        <div className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm">
          Some past months have no labor or operating costs entered, so their net equals gross profit.{" "}
          <Link to="/costs" className="font-medium text-brand underline">Enter monthly costs</Link>
        </div>
      )}
      <Card title="Gross profit vs costs" subtitle="The current month's labor and opex are prorated to the days elapsed">
        <div className="h-64">
          <ResponsiveContainer>
            <ComposedChart data={data.map((m) => ({ ...m, label: monthLabel(m.month) }))} margin={{ left: -10, right: 8 }}>
              <CartesianGrid vertical={false} stroke="#eef0f3" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis tickFormatter={compactMoney} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip formatter={(v) => money(Number(v))} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="labor" name="Labor" stackId="c" fill="#94a3b8" />
              <Bar dataKey="opex" name="Operating exp." stackId="c" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
              <Line dataKey="grossProfit" name="Gross profit" stroke="#E8571A" strokeWidth={2} dot={false} />
              <Line dataKey="net" name="Net" stroke="#15803d" strokeWidth={2} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card title="By month">
        <Table rows={[...data].reverse()} cols={[
          { key: "m", label: "Month", render: (m) => monthLabel(m.month) },
          { key: "r", label: "Revenue", align: "right", render: (m) => money(m.rxRevenue + m.otcRevenue) },
          { key: "g", label: "Gross profit", align: "right", render: (m) => money(m.grossProfit) },
          { key: "l", label: "Labor", align: "right", render: (m) => money(m.labor) },
          { key: "o", label: "Opex", align: "right", render: (m) => money(m.opex) },
          { key: "n", label: "Net", align: "right", render: (m) => <span className={m.net < 0 ? "text-bad" : "text-good"}>{money(m.net)}</span> },
          { key: "p", label: "Net %", align: "right", render: (m) => pct(m.netMargin) },
        ]} />
      </Card>
    </div>
  );
}
