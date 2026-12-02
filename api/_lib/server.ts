// Shared server helpers for Vercel functions. Files under api/_lib are not routes.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Resend } from "resend";

export function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

/** Service-role client: bypasses RLS. Server only — never expose this key to the browser. */
export function adminDb(): SupabaseClient {
  return createClient(need("VITE_SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });
}

export const resend = () => new Resend(need("RESEND_API_KEY"));

/** Read the raw body (needed for webhook signature checks). */
export async function rawBody(req: AsyncIterable<Buffer | string>): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(typeof c === "string" ? Buffer.from(c) : c);
  return Buffer.concat(chunks).toString("utf8");
}

/** True for Vercel Cron calls (Authorization: Bearer $CRON_SECRET). */
export function isCron(headers: Record<string, string | string[] | undefined>): boolean {
  const secret = process.env.CRON_SECRET;
  return !!secret && headers.authorization === `Bearer ${secret}`;
}

/** True when the caller is a signed-in app user (Supabase JWT in Authorization header). */
export async function isStaff(headers: Record<string, string | string[] | undefined>): Promise<boolean> {
  const auth = String(headers.authorization ?? "");
  if (!auth.startsWith("Bearer ")) return false;
  const { data, error } = await adminDb().auth.getUser(auth.slice(7));
  return !error && !!data.user;
}

/** "Name <a@b.com>" or "a@b.com" → "a@b.com" */
export const emailAddress = (s: string) => (s.match(/<([^>]+)>/)?.[1] ?? s).trim().toLowerCase();
