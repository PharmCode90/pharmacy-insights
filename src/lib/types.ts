export type PayerTier =
  | "Compound"
  | "In-House"
  | "Commercial"
  | "Medicare Part D"
  | "Medicaid"
  | "Other";

export const PAYER_TIERS: PayerTier[] = [
  "Compound",
  "In-House",
  "Commercial",
  "Medicare Part D",
  "Medicaid",
  "Other",
];

/** Mirrors public.rx_transactions (column names match the Lovable schema). */
export interface RxRow {
  location: string;
  date_filled: string; // yyyy-MM-dd
  rx_number: string;
  is_compound: boolean;
  is_generic: boolean;
  patient_id: string | null;
  payer_name: string | null;
  payer_type_raw: string | null;
  payer_tier: PayerTier;
  bin: string | null;
  drug_name: string | null;
  ndc: string | null;
  qty: number | null;
  days_supply: number | null;
  net_profit: number | null;
  acq_cost: number | null;
  total_paid: number | null;
  margin_pct: number | null;
  prescriber: string | null;
  is_reversed?: boolean | null;
}

/** Mirrors public.otc_transactions. */
export interface OtcRow {
  location: string;
  period_start: string;
  period_end: string;
  item_name: string;
  department: string | null;
  brand: string;
  qty: number | null;
  revenue: number | null;
  cost: number | null;
  profit: number | null;
  margin_pct: number | null;
  is_adjusted: boolean;
  adjustment_reason: string | null;
  is_shipping: boolean;
}

/** Mirrors public.opex_costs. Only category = 'Operating Expense' counts toward P&L. */
export interface OpexRow {
  location: string;
  month: string; // yyyy-MM-01
  category: string;
  amount: number;
}

/** Mirrors public.labor_costs. */
export interface LaborRow {
  location: string;
  month: string;
  pharmacist_wages: number;
  technician_wages: number;
  benefits_taxes: number;
  other_labor: number;
}

export interface DateRange {
  start: string;
  end: string;
  location?: string; // undefined = all stores
}
