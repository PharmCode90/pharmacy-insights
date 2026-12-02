export const money = (v: number, digits = 0) =>
  v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: digits, minimumFractionDigits: digits });
export const compactMoney = (v: number) =>
  Math.abs(v) >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` :
  Math.abs(v) >= 1000 ? `$${(v / 1000).toFixed(Math.abs(v) >= 100000 ? 0 : 1)}k` : money(v);
export const pct = (v: number | null | undefined, digits = 1) => (v == null || !isFinite(v) ? "—" : `${v.toFixed(digits)}%`);
export const signedPct = (v: number | null | undefined) => (v == null || !isFinite(v) ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(0)}%`);
export const int = (v: number) => Math.round(v).toLocaleString("en-US");
export const monthLabel = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });
};
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
