-- Pharmacy Insights core schema. Column names match Lawrence Insights so the
-- same app can point at either database. Paste into Supabase → SQL Editor → Run.

create type public.payer_tier as enum ('Compound','In-House','Commercial','Medicare Part D','Medicaid','Other');

create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;

create table public.rx_transactions (
  id uuid primary key default gen_random_uuid(),
  location text not null,
  date_filled date not null,
  rx_number text not null,
  is_compound boolean not null default false,
  is_generic boolean not null default false,
  patient_id text,               -- PHI-adjacent: keep RLS on
  payer_name text,
  payer_type_raw text,
  payer_tier public.payer_tier not null default 'Other',
  bin text,
  drug_name text,
  ndc text,
  qty numeric,
  days_supply int,
  net_profit numeric,
  acq_cost numeric,
  total_paid numeric,
  margin_pct numeric,
  prescriber text,
  is_reversed boolean default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (date_filled, rx_number, location)
);
create index rx_date_loc_idx on public.rx_transactions (date_filled, location);
create index rx_compound_idx on public.rx_transactions (date_filled) where is_compound;
create trigger rx_updated_at before update on public.rx_transactions for each row execute function public.set_updated_at();

create table public.otc_transactions (
  id uuid primary key default gen_random_uuid(),
  location text not null,
  period_start date not null,
  period_end date not null,
  item_name text not null,
  department text,
  brand text,
  qty int,
  revenue numeric,
  cost numeric,
  profit numeric,
  margin_pct numeric,
  is_adjusted boolean not null default false,
  adjustment_reason text,
  is_shipping boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (period_start, period_end, item_name, location)
);
create trigger otc_updated_at before update on public.otc_transactions for each row execute function public.set_updated_at();

create table public.labor_costs (
  id uuid primary key default gen_random_uuid(),
  location text not null,
  month date not null,
  pharmacist_wages numeric(12,2) not null default 0,
  technician_wages numeric(12,2) not null default 0,
  benefits_taxes numeric(12,2) not null default 0,
  other_labor numeric(12,2) not null default 0,
  notes text,
  unique (location, month)
);

create table public.opex_costs (
  id uuid primary key default gen_random_uuid(),
  location text not null,
  month date not null,
  category text not null,         -- only 'Operating Expense' counts in the P&L
  amount numeric(12,2) not null default 0,
  notes text
);
create unique index opex_loc_month_cat_idx on public.opex_costs (location, month, category);

-- Row-level security: signed-in staff only. Nothing is readable with just the anon key.
do $$
declare t text;
begin
  foreach t in array array['rx_transactions','otc_transactions','labor_costs','opex_costs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy "staff read" on public.%I for select to authenticated using (true)', t);
    execute format('create policy "staff insert" on public.%I for insert to authenticated with check (true)', t);
    execute format('create policy "staff update" on public.%I for update to authenticated using (true) with check (true)', t);
  end loop;
end $$;
-- OTC uploads replace a store's month, so staff need delete on that table.
grant delete on public.otc_transactions to authenticated;
create policy "staff delete" on public.otc_transactions for delete to authenticated using (true);
