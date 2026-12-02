import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { CONFIG } from "@/config";
import { supabase } from "@/lib/data";

/** Demo mode: no login. Supabase mode: email + password via Supabase Auth. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!supabase || session) return <>{children}</>;
  if (session === undefined) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const { error } = await supabase!.auth.signInWithPassword({ email, password });
    if (error) setError(error.message);
  };

  return (
    <div className="flex min-h-full items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-xl border border-line bg-surface p-6">
        <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">{CONFIG.pharmacyName}</div>
        <h1 className="mb-5 text-xl font-semibold">Pharmacy Insights</h1>
        <label className="mb-1 block text-sm font-medium">Email</label>
        <input className="mb-3 w-full rounded-lg border border-line px-3 py-2" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <label className="mb-1 block text-sm font-medium">Password</label>
        <input className="mb-4 w-full rounded-lg border border-line px-3 py-2" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="mb-3 text-sm text-bad">{error}</p>}
        <button className="w-full rounded-lg bg-brand py-2 font-medium text-white">Sign in</button>
        <p className="mt-3 text-xs text-muted">Accounts are created by an admin in Supabase → Authentication → Users.</p>
      </form>
    </div>
  );
}
