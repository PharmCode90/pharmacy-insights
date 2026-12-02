import { useState } from "react";
import { CONFIG, IS_DEMO } from "@/config";
import { Badge, Card, Table } from "@/components/ui";
import { binReview, parseOtcWorkbook, parseRxWorkbook } from "@/lib/parsers";
import { saveOtc, saveRx } from "@/lib/data";
import { int, money, today } from "@/lib/format";
import type { OtcRow, RxRow } from "@/lib/types";

type Parsed = { kind: "rx"; rows: RxRow[]; errors: string[] } | { kind: "otc"; rows: OtcRow[]; errors: string[] };

export default function Import() {
  const [kind, setKind] = useState<"rx" | "otc">("rx");
  const [location, setLocation] = useState(CONFIG.locations[0]);
  const [periodStart, setPeriodStart] = useState(today().slice(0, 8) + "01");
  const [periodEnd, setPeriodEnd] = useState(today());
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setStatus(null);
    // Store codes in file names are pharmacy-specific — pick the store explicitly here.
    const buf = await f.arrayBuffer();
    setParsed(kind === "rx"
      ? { kind, ...parseRxWorkbook(buf, location) }
      : { kind, ...parseOtcWorkbook(buf, location, periodStart, periodEnd) });
  };

  const save = async () => {
    if (!parsed) return;
    setStatus("Saving…");
    try {
      const r = parsed.kind === "rx" ? await saveRx(parsed.rows) : await saveOtc(parsed.rows);
      setStatus(`Saved ${int(r.inserted)} rows${r.duplicates ? ` (${int(r.duplicates)} already loaded)` : ""}.${IS_DEMO ? " Demo mode: kept in this browser tab only." : " Existing rows were updated."}`);
      setParsed(null);
    } catch (e) {
      setStatus(`Failed: ${(e as Error).message}`);
    }
  };

  return (
    <div className="space-y-4">
      <Card title="Import a PioneerRx report" subtitle="Rx: the 29-column Rx Analytics export (.xlsx). OTC: POS item sales export (.xlsx/.csv) for a period.">
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="flex flex-col gap-1">Report
            <select className="rounded-lg border border-line px-2 py-1.5" value={kind} onChange={(e) => { setKind(e.target.value as "rx" | "otc"); setParsed(null); }}>
              <option value="rx">Rx transactions</option><option value="otc">OTC sales</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">Store
            <select className="rounded-lg border border-line px-2 py-1.5" value={location} onChange={(e) => setLocation(e.target.value)}>
              {CONFIG.locations.map((l) => <option key={l}>{l}</option>)}
            </select>
          </label>
          {kind === "otc" && (
            <>
              <label className="flex flex-col gap-1">From<input type="date" className="rounded-lg border border-line px-2 py-1" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} /></label>
              <label className="flex flex-col gap-1">To<input type="date" className="rounded-lg border border-line px-2 py-1" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} /></label>
            </>
          )}
          <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => onFile(e.target.files?.[0])} className="text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand file:px-3 file:py-1.5 file:text-white" />
        </div>
        {status && <p className="mt-3 text-sm">{status}</p>}
      </Card>

      {parsed?.kind === "rx" && (
        <Card
          title="BIN review — confirm your in-house BIN(s)"
          subtitle={`Every claim on a confirmed BIN counts as In-House. Confirmed now: ${CONFIG.inHouseBins.join(", ") || "none"} (VITE_IN_HOUSE_BINS). If one of the BINs below is your in-house account, add it there.`}
        >
          <Table
            rows={binReview(parsed.rows)}
            cols={[
              { key: "b", label: "BIN", render: (r) => r.bin },
              { key: "n", label: "Payer names", render: (r) => <span className="text-xs">{r.names}</span> },
              { key: "t", label: "Payer type", render: (r) => <span className="text-xs text-muted">{r.types}</span> },
              { key: "c", label: "Rx", align: "right", render: (r) => int(r.count) },
              { key: "h", label: "", render: (r) => (r.inHouse ? <Badge tone="good">In-house</Badge> : null) },
            ]}
          />
        </Card>
      )}

      {parsed && (
        <Card
          title={`Preview — ${int(parsed.rows.length)} rows`}
          subtitle={parsed.errors.length ? `${parsed.errors.length} rows skipped: ${parsed.errors.slice(0, 3).join("; ")}` : "No errors"}
          action={<button onClick={save} disabled={!parsed.rows.length} className="rounded-lg bg-brand px-4 py-1.5 text-sm font-medium text-white disabled:opacity-40">Save</button>}
        >
          {parsed.kind === "rx" ? (
            <Table rows={parsed.rows} max={25} cols={[
              { key: "d", label: "Date", render: (r) => r.date_filled },
              { key: "x", label: "Rx #", render: (r) => r.rx_number },
              { key: "g", label: "Drug", render: (r) => r.drug_name },
              { key: "t", label: "Tier", render: (r) => r.payer_tier },
              { key: "p", label: "Paid", align: "right", render: (r) => money(r.total_paid ?? 0, 2) },
              { key: "n", label: "Profit", align: "right", render: (r) => money(r.net_profit ?? 0, 2) },
            ]} />
          ) : (
            <Table rows={parsed.rows} max={25} cols={[
              { key: "i", label: "Item", render: (r) => r.item_name },
              { key: "q", label: "Qty", align: "right", render: (r) => int(r.qty ?? 0) },
              { key: "r", label: "Revenue", align: "right", render: (r) => money(r.revenue ?? 0, 2) },
              { key: "p", label: "Profit", align: "right", render: (r) => money(r.profit ?? 0, 2) },
              { key: "a", label: "Note", render: (r) => r.adjustment_reason ?? (r.is_shipping ? "Shipping — excluded" : "") },
            ]} />
          )}
        </Card>
      )}
    </div>
  );
}
