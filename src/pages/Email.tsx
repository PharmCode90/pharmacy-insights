import { useEffect, useState } from "react";
import { IS_DEMO } from "@/config";
import { Badge, Card, Table } from "@/components/ui";
import { buildReportEmail, reportRange, type ReportKind } from "@/lib/email/reports";
import {
  deleteRecipient, getImports, getPreviewRows, getRecipients, saveRecipient, sendReportNow,
  type ImportLog, type Recipient,
} from "@/lib/data";
import { useAsync } from "@/lib/filters";
import { int, today } from "@/lib/format";

const KINDS: { id: ReportKind; label: string; when: string }[] = [
  { id: "daily", label: "Daily snapshot", when: "Tue–Sat morning, covers the prior business day" },
  { id: "weekly", label: "Weekly summary", when: "Monday morning, covers Mon–Sun" },
  { id: "monthly", label: "Monthly report", when: "2nd of the month, last month + growth" },
];

function Preview() {
  const [kind, setKind] = useState<ReportKind>("daily");
  const { data, error, loading } = useAsync(async () => {
    const range = reportRange(kind, today());
    const end = new Date(`${range.end}T12:00:00`);
    const start = kind === "monthly" ? new Date(end.getFullYear(), end.getMonth() - 11, 1).toISOString().slice(0, 10) : range.start;
    const { rx, otc } = await getPreviewRows(start, range.end);
    return buildReportEmail(kind, { range, rx, otc: otc.filter((o) => o.period_start >= range.start.slice(0, 8) + "01" && o.period_end <= range.end) });
  }, [kind]);
  return (
    <Card
      title="Preview"
      subtitle={data?.subject ?? "Exactly what recipients get — aggregates only, no patient IDs or Rx numbers"}
      action={
        <select className="rounded-lg border border-line px-2 py-1 text-sm" value={kind} onChange={(e) => setKind(e.target.value as ReportKind)}>
          {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
        </select>
      }
    >
      {loading || !data ? <p className="text-sm text-muted">{error ?? "Building…"}</p> : (
        <iframe title="Email preview" srcDoc={data.html} className="h-[640px] w-full rounded-lg border border-line bg-canvas" />
      )}
    </Card>
  );
}

function Recipients() {
  const [list, setList] = useState<Recipient[]>([]);
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const reload = () => getRecipients().then(setList, (e) => setMsg(e.message));
  useEffect(() => { reload(); }, []);

  const toggle = async (r: Recipient, key: "daily" | "weekly" | "monthly" | "is_active") => {
    await saveRecipient({ ...r, [key]: !r[key] }).catch((e) => setMsg(e.message));
    reload();
  };
  const add = async () => {
    if (!email.includes("@")) return;
    await saveRecipient({ email, name: null, daily: true, weekly: false, monthly: true, is_active: true }).catch((e) => setMsg(e.message));
    setEmail("");
    reload();
  };
  const test = async (kind: ReportKind, to?: string) => {
    setMsg("Sending…");
    try {
      const r = await sendReportNow(kind, to);
      setMsg(r.note ?? `Sent ${r.sent} email${r.sent === 1 ? "" : "s"}: ${r.subject}`);
    } catch (e) { setMsg((e as Error).message); }
  };

  return (
    <Card title="Recipients" subtitle={KINDS.map((k) => `${k.label}: ${k.when}`).join(" · ")}>
      <div className="mb-3 flex flex-wrap gap-2">
        <input className="min-w-0 flex-1 rounded-lg border border-line px-3 py-1.5 text-sm" placeholder="name@pharmacy.com" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
        <button onClick={add} className="rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white">Add</button>
      </div>
      <Table rows={list} empty="No recipients yet" cols={[
        { key: "e", label: "Email", render: (r) => <span className={r.is_active ? "" : "text-muted line-through"}>{r.email}</span> },
        ...(["daily", "weekly", "monthly"] as const).map((k) => ({
          key: k, label: k[0].toUpperCase() + k.slice(1),
          render: (r: Recipient) => <input type="checkbox" checked={r[k]} onChange={() => toggle(r, k)} />,
        })),
        { key: "t", label: "", render: (r) => (
          <span className="flex gap-3 text-xs">
            <button className="text-brand" onClick={() => test("daily", r.email)}>Send test</button>
            <button className="text-muted" onClick={() => toggle(r, "is_active")}>{r.is_active ? "Pause" : "Resume"}</button>
            <button className="text-bad" onClick={() => r.id && deleteRecipient(r.id).then(reload)}>Remove</button>
          </span>
        ) },
      ]} />
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        {KINDS.map((k) => <button key={k.id} onClick={() => test(k.id)} className="rounded-lg border border-line px-3 py-1.5 hover:bg-gray-50">Send {k.label.toLowerCase()} to list now</button>)}
      </div>
      {msg && <p className="mt-3 text-sm">{msg}</p>}
    </Card>
  );
}

function ImportLogCard() {
  const { data, error, loading } = useAsync(getImports, []);
  const tone = (s: string) => (s === "success" ? "good" : s === "failed" ? "bad" : "neutral");
  return (
    <Card title="Emailed reports received" subtitle="Last 50 attachments PioneerRx sent to the inbound address">
      {loading ? <p className="text-sm text-muted">Loading…</p> : error ? <p className="text-sm text-bad">{error}</p> : (
        <Table<ImportLog> rows={data ?? []} empty="Nothing received yet" cols={[
          { key: "r", label: "Received", render: (r) => new Date(r.received_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) },
          { key: "f", label: "File", render: (r) => <span className="line-clamp-1">{r.filename ?? r.subject}</span> },
          { key: "k", label: "Type", render: (r) => r.kind?.toUpperCase() ?? "—" },
          { key: "l", label: "Store", render: (r) => r.location ?? "—" },
          { key: "n", label: "Rows", align: "right", render: (r) => int(r.rows_saved) },
          { key: "s", label: "Status", render: (r) => <Badge tone={tone(r.status)}>{r.status}</Badge> },
          { key: "m", label: "Note", render: (r) => <span className="text-xs text-muted">{r.message}</span> },
        ]} />
      )}
    </Card>
  );
}

export default function Email() {
  return (
    <div className="space-y-4">
      {IS_DEMO && (
        <Card title="Email is off in demo mode" subtitle="Connect Supabase, Resend and Vercel to turn it on — see EMAIL_SETUP.md. The preview below runs on demo data.">
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li><b>In:</b> PioneerRx emails scheduled reports to your Resend receiving address → saved automatically.</li>
            <li><b>Out:</b> daily, weekly and monthly summaries emailed to your list on a schedule.</li>
          </ol>
        </Card>
      )}
      {!IS_DEMO && <ImportLogCard />}
      {!IS_DEMO && <Recipients />}
      <Preview />
    </div>
  );
}
