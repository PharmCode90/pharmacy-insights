import { NavLink, Outlet } from "react-router-dom";
import { CONFIG, IS_DEMO } from "@/config";
import { PRESETS, useFilters, type Preset } from "@/lib/filters";
import { supabase } from "@/lib/data";

const NAV = [
  { to: "/", label: "Dashboard" },
  { to: "/growth", label: "Growth & Compounding" },
  { to: "/batch-planner", label: "Batch Planner" },
  { to: "/pl", label: "Monthly P&L" },
  { to: "/costs", label: "Costs" },
  { to: "/import", label: "Import" },
  { to: "/email", label: "Email" },
];

export function Layout() {
  const { preset, setPreset, location, setLocation } = useFilters();
  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-10 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
          <div className="mr-auto">
            <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">{CONFIG.pharmacyName}</div>
            <div className="text-lg font-semibold leading-tight">Pharmacy Insights</div>
          </div>
          {IS_DEMO && <span className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-medium text-brand">Demo data</span>}
          <select className="rounded-lg border border-line bg-surface px-2 py-1.5 text-sm" value={location ?? ""} onChange={(e) => setLocation(e.target.value || undefined)}>
            <option value="">All stores</option>
            {CONFIG.locations.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
          <select className="rounded-lg border border-line bg-surface px-2 py-1.5 text-sm" value={preset} onChange={(e) => setPreset(e.target.value as Preset)}>
            {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          {supabase && (
            <button className="text-sm text-muted hover:text-ink" onClick={() => supabase!.auth.signOut()}>Sign out</button>
          )}
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 pb-2">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end className={({ isActive }) =>
              `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ${isActive ? "bg-brand text-white" : "text-muted hover:bg-gray-100 hover:text-ink"}`}>
              {n.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-5">
        <Outlet />
      </main>
    </div>
  );
}
