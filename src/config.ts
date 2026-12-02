// Everything a new pharmacy changes lives here (or in .env).
// No Supabase keys set → the app runs in DEMO mode on synthetic data.

// Browser: vite.config.ts injects the VITE_* values as __APP_ENV__.
// Server (Vercel /api functions): the same VITE_* names come from process.env.
declare const __APP_ENV__: Record<string, string> | undefined;
const env = (typeof __APP_ENV__ !== "undefined"
  ? __APP_ENV__
  : typeof process !== "undefined" ? process.env : {}) as Record<string, string | undefined>;

export const CONFIG = {
  pharmacyName: env.VITE_PHARMACY_NAME || "Demo Pharmacy",
  /** Store names, comma-separated in .env (e.g. "Ozark,Springfield"). */
  locations: (env.VITE_LOCATIONS || "Main Street,Westside")
    .split(",")
    .map((s: string) => s.trim())
    .filter(Boolean),
  /**
   * BIN(s) the pharmacy has confirmed as in-house accounts (comma-separated).
   * Every claim on these BINs counts as In-House, whatever the payer name.
   * Confirm them with `npm run check:bins -- <Rx export>` or the Import page's BIN review.
   */
  inHouseBins: (env.VITE_IN_HOUSE_BINS || env.VITE_IN_HOUSE_BIN || "999999")
    .split(",")
    .map((s: string) => s.trim())
    .filter(Boolean),
  /** OTC rows with no cost get this assumed margin. */
  otcZeroCostMargin: Number(env.VITE_OTC_ZERO_COST_MARGIN || 0.4),
  /**
   * Store codes that appear in PioneerRx report filenames/subjects, e.g. "DT=Downtown,NS=Northside".
   * Used to route emailed reports to the right store.
   */
  storeCodes: Object.fromEntries(
    (env.VITE_STORE_CODES || "MAIN=Main Street,WEST=Westside")
      .split(",")
      .map((pair: string) => pair.split("=").map((s) => s.trim()))
      .filter((p: string[]) => p.length === 2 && p[0] && p[1]),
  ) as Record<string, string>,
  /** Brand color (CSS color). */
  brandColor: env.VITE_BRAND_COLOR || "#E8571A",
  supabaseUrl: env.VITE_SUPABASE_URL || "",
  supabaseAnonKey: env.VITE_SUPABASE_ANON_KEY || "",
};

export const IS_DEMO = !CONFIG.supabaseUrl || !CONFIG.supabaseAnonKey;
