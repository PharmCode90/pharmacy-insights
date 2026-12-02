import type { ReactNode } from "react";

export function Card({ title, subtitle, action, children, className = "" }: { title?: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-xl border border-line bg-surface p-4 sm:p-5 ${className}`}>
      {(title || action) && (
        <header className="mb-3 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-sm font-semibold">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Metric({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "good" | "bad" }) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-surface p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className="num mt-1 text-2xl font-semibold">{value}</div>
      {sub && <div className={`num mt-1 text-xs ${tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : "text-muted"}`}>{sub}</div>}
    </div>
  );
}

export function Table<T>({ rows, cols, empty = "No rows", max }: {
  rows: T[];
  cols: { key: string; label: string; render: (r: T) => ReactNode; align?: "right" }[];
  empty?: string;
  max?: number;
}) {
  const shown = max ? rows.slice(0, max) : rows;
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            {cols.map((c) => (
              <th key={c.key} className={`px-4 py-2 font-medium sm:px-2 ${c.align === "right" ? "text-right" : ""}`}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.length === 0 && (
            <tr><td colSpan={cols.length} className="px-2 py-6 text-center text-muted">{empty}</td></tr>
          )}
          {shown.map((r, i) => (
            <tr key={i} className="border-b border-line/60 last:border-0">
              {cols.map((c) => (
                <td key={c.key} className={`num px-4 py-2 sm:px-2 ${c.align === "right" ? "text-right" : ""}`}>{c.render(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "bad" | "brand" }) {
  const cls = {
    neutral: "bg-gray-100 text-gray-700",
    good: "bg-green-50 text-green-700",
    bad: "bg-red-50 text-red-700",
    brand: "bg-orange-50 text-brand",
  }[tone];
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{children}</span>;
}

export function Loading({ error }: { error?: string | null }) {
  return <div className="p-10 text-center text-sm text-muted">{error ? <span className="text-bad">{error}</span> : "Loading…"}</div>;
}
