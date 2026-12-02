import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { getMonthCosts, saveMonthCosts, type MonthCosts } from "@/lib/data";
import { money, monthLabel, today } from "@/lib/format";

const FIELDS: { key: keyof Omit<MonthCosts, "location">; label: string }[] = [
  { key: "pharmacist_wages", label: "Pharmacist wages" },
  { key: "technician_wages", label: "Technician wages" },
  { key: "benefits_taxes", label: "Benefits & payroll taxes" },
  { key: "other_labor", label: "Other labor" },
  { key: "operating_expense", label: "Operating expenses (rent, utilities, software, supplies…)" },
];

function lastMonth() {
  const d = new Date(`${today()}T12:00:00`);
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

export default function Costs() {
  const [month, setMonth] = useState(lastMonth());
  const [rows, setRows] = useState<MonthCosts[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    setRows(null);
    setMsg(null);
    getMonthCosts(month).then(setRows, (e) => setMsg(e.message));
  }, [month]);

  const set = (i: number, key: keyof MonthCosts, v: string) =>
    setRows((rs) => rs && rs.map((r, j) => (j === i ? { ...r, [key]: Number(v.replace(/[$,]/g, "")) || 0 } : r)));

  const save = async () => {
    if (!rows) return;
    try {
      await saveMonthCosts(month, rows);
      setMsg(`Saved ${monthLabel(month.slice(0, 7))}.`);
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  return (
    <Card
      title="Monthly costs"
      subtitle="Enter each store's labor and operating expenses once a month (from payroll and your P&L/QuickBooks). The Monthly P&L subtracts these from gross profit. Drug costs are already in the Rx and OTC reports — don't include them here."
      action={<input type="month" className="rounded-lg border border-line px-2 py-1 text-sm" value={month.slice(0, 7)} onChange={(e) => e.target.value && setMonth(`${e.target.value}-01`)} />}
    >
      {!rows ? <p className="text-sm text-muted">{msg ?? "Loading…"}</p> : (
        <>
          <div className="-mx-4 overflow-x-auto sm:mx-0">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="px-4 py-2 font-medium sm:px-2">{monthLabel(month.slice(0, 7))}</th>
                  {rows.map((r) => <th key={r.location} className="px-2 py-2 text-right font-medium">{r.location}</th>)}
                </tr>
              </thead>
              <tbody>
                {FIELDS.map((f) => (
                  <tr key={f.key} className="border-b border-line/60">
                    <td className="px-4 py-2 sm:px-2">{f.label}</td>
                    {rows.map((r, i) => (
                      <td key={r.location} className="px-2 py-1 text-right">
                        <input inputMode="decimal" className="num w-32 rounded-md border border-line px-2 py-1 text-right" value={r[f.key] || ""} placeholder="0" onChange={(e) => set(i, f.key, e.target.value)} />
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="font-medium">
                  <td className="px-4 py-2 sm:px-2">Total</td>
                  {rows.map((r) => <td key={r.location} className="num px-2 py-2 text-right">{money(FIELDS.reduce((a, f) => a + r[f.key], 0))}</td>)}
                </tr>
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <button onClick={save} className="rounded-lg bg-brand px-4 py-1.5 text-sm font-medium text-white">Save</button>
            {msg && <span className="text-sm">{msg}</span>}
          </div>
        </>
      )}
    </Card>
  );
}
