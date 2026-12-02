-- Email: inbound report log + outbound report recipients.

create table public.report_imports (
  id uuid primary key default gen_random_uuid(),
  received_at timestamptz not null default now(),
  source text not null default 'email',        -- 'email' | 'upload'
  sender text,
  subject text,
  filename text,
  kind text,                                   -- 'rx' | 'otc' | null when skipped
  location text,
  period_start date,
  period_end date,
  rows_parsed int not null default 0,
  rows_saved int not null default 0,
  status text not null,                        -- 'success' | 'skipped' | 'failed'
  message text,
  email_id text                                -- Resend received-email id
);
create index report_imports_received_idx on public.report_imports (received_at desc);

create table public.email_recipients (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text,
  daily boolean not null default true,      -- daily snapshot (yesterday)
  weekly boolean not null default false,    -- Monday: last week
  monthly boolean not null default true,    -- 2nd of month: last month + growth
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (email)
);

alter table public.report_imports enable row level security;
alter table public.email_recipients enable row level security;
revoke all on public.report_imports from anon;
revoke all on public.email_recipients from anon;
grant select on public.report_imports to authenticated;
grant select, insert, update, delete on public.email_recipients to authenticated;
create policy "staff read imports" on public.report_imports for select to authenticated using (true);
create policy "staff manage recipients" on public.email_recipients for all to authenticated using (true) with check (true);
-- Inserts into report_imports come only from the server (service role bypasses RLS).
