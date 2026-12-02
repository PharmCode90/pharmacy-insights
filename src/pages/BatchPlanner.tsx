import { useMemo, useState } from "react";
import { CONFIG } from "@/config";
import { Badge, Card, Loading, Metric, Table } from "@/components/ui";
import { computeBatchPlanner, type PlannerRow } from "@/lib/analytics/batchPlanner";
import { getRx } from "@/lib/data";
import { useAsync } from "@/lib/filters";
import { int, money, today } from "@/lib/format";

function Spark({ weekly }: { weekly: number[] }) {
  const max = Math.max(1, ...weekly);
  return (
    <span className="inline-flex h-5 items-end gap-px">
      {weekly.map((q, i) => (
        <i key={i} className={`w-1 rounded-sm ${i >= 9 ? "bg-brand" : "bg-gray-300"}`} style={{ height: `${Math.max(8, (q / max) * 100)}%` }} />
      ))}
    </span>
  );
}

const TREND_TONE = { Rising: "good", Steady: "neutral", Slowing: "bad", Stopped: "bad" } as const;

export default function BatchPlanner() {
  const asOf = today();
  const [tier, setTier] = useState<"all" | PlannerRow["tier"]>("Batch");
  const [covers, setCovers] = useState(4);
  const { data: rx, error, loading } = useAsync(async () => {
    const d = new Date(`${asOf}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 92);
    return getRx({ start: d.toISOString().slice(0, 10), end: asOf }); // planner always uses both stores
  }, []);
  const rows = useMemo(() => (rx ? computeBatchPlanner(rx, asOf, {}, covers) : []), [rx, asOf, covers]);

  if (loading || !rx) return <Loading error={error} />;
  const shown = tier === "all" ? rows : rows.filter((r) => r.tier === tier);
  const count = (t: PlannerRow["tier"]) => rows.filter((r) => r.tier === t).length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Batch now" value={int(count("Batch"))} sub="Active 10+ of 13 weeks" />
        <Metric label="Watch" value={int(count("Watch"))} sub="Active 6+ weeks" />
        <Metric label="Make to order" value={int(count("To order"))} sub="Too sporadic to batch" />
        <Metric label="13-wk compound GP" value={money(rows.reduce((a, r) => a + r.gp, 0))} sub={`${int(rows.length)} formulas`} />
      </div>

      <Card
        title="Anticipatory compounding"
        subtitle="13-week dispensing velocity per formula. Batch size = max(avg, last-4-week rate) × weeks covered, rounded to the common fill. Weeks are capped so the batch can still be dispensed inside its BUD."
        action={
          <div className="flex items-center gap-2 text-sm">
            <label className="text-muted">Cover</label>
            <select className="rounded-lg border border-line px-2 py-1" value={covers} onChange={(e) => setCovers(Number(e.target.value))}>
              {[1, 2, 3, 4, 6, 8].map((w) => <option key={w} value={w}>{w} wk</option>)}
            </select>
            <select className="rounded-lg border border-line px-2 py-1" value={tier} onChange={(e) => setTier(e.target.value as typeof tier)}>
              <option value="all">All</option><option>Batch</option><option>Watch</option><option>To order</option>
            </select>
          </div>
        }
      >
        <Table rows={shown} cols={[
          { key: "c", label: "Formula", render: (r) => <div><div className="font-medium">{r.compound}</div><div className="text-xs text-muted">{r.form} · BUD {r.bud_days}d · dispense ≤{r.dispense_days}d</div></div> },
          { key: "w", label: "13 weeks", render: (r) => <Spark weekly={r.weekly} /> },
          { key: "t", label: "Trend", render: (r) => <Badge tone={TREND_TONE[r.trend]}>{r.trend}</Badge> },
          { key: "a", label: "Avg/wk", align: "right", render: (r) => r.avg_wk },
          { key: "l", label: "Last 4/wk", align: "right", render: (r) => r.last4_wk },
          ...CONFIG.locations.map((loc) => ({ key: loc, label: loc, align: "right" as const, render: (r: PlannerRow) => int(r.byLocation[loc] ?? 0) })),
          { key: "f", label: "Fill", align: "right", render: (r) => r.common_fill },
          { key: "b", label: "Batch", align: "right", render: (r) => <span className="font-semibold">{r.batch_qty ? int(r.batch_qty) : "—"}</span> },
          { key: "x", label: "", render: (r) => <>{r.capped && <Badge tone="brand">BUD cap {r.batch_weeks}wk</Badge>} {r.exceeds && <Badge tone="bad">DS &gt; dispense</Badge>}</> },
        ]} />
      </Card>
    </div>
  );
}
