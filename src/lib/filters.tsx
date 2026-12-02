import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { DateRange } from "./types";
import { today } from "./format";

export type Preset = "mtd" | "last30" | "last90" | "ytd" | "last12";
export const PRESETS: { id: Preset; label: string }[] = [
  { id: "mtd", label: "Month to date" },
  { id: "last30", label: "Last 30 days" },
  { id: "last90", label: "Last 90 days" },
  { id: "ytd", label: "Year to date" },
  { id: "last12", label: "Last 12 months" },
];

function rangeFor(p: Preset, end = today()): { start: string; end: string } {
  const d = new Date(`${end}T00:00:00Z`);
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  const back = (days: number) => { const x = new Date(d); x.setUTCDate(x.getUTCDate() - days + 1); return iso(x); };
  switch (p) {
    case "mtd": return { start: end.slice(0, 8) + "01", end };
    case "last30": return { start: back(30), end };
    case "last90": return { start: back(90), end };
    case "ytd": return { start: end.slice(0, 5) + "01-01", end };
    case "last12": return { start: iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 11, 1))), end };
  }
}

interface Ctx { preset: Preset; setPreset: (p: Preset) => void; location: string | undefined; setLocation: (l: string | undefined) => void; range: DateRange }
const FilterCtx = createContext<Ctx | null>(null);

export function FilterProvider({ children }: { children: ReactNode }) {
  const [preset, setPreset] = useState<Preset>("last90");
  const [location, setLocation] = useState<string | undefined>(undefined);
  const range = useMemo(() => ({ ...rangeFor(preset), location }), [preset, location]);
  return <FilterCtx.Provider value={{ preset, setPreset, location, setLocation, range }}>{children}</FilterCtx.Provider>;
}

export const useFilters = () => {
  const c = useContext(FilterCtx);
  if (!c) throw new Error("FilterProvider missing");
  return c;
};

/** Tiny async hook: re-runs when deps change. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fn().then(
      (data) => live && setState({ data, error: null, loading: false }),
      (e: Error) => live && setState({ data: null, error: e.message, loading: false }),
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}
