-- Ciclo mensual y snapshot de cierre.
-- Ejecutar en el SQL Editor de Supabase (o `supabase db push`).

-- ---------------------------------------------------------------------------
-- Ciclo activo: un registro por usuario, año y mes.
-- ---------------------------------------------------------------------------

create table public.ciclos_mensuales (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  anio smallint not null check (anio between 2000 and 2100),
  mes smallint not null check (mes between 1 and 12),
  estado text not null default 'abierto' check (estado in ('abierto', 'cerrado')),
  ingreso_base numeric(12, 2) not null default 0 check (ingreso_base >= 0),
  cerrado_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, anio, mes)
);

create index idx_ciclos_user_periodo on public.ciclos_mensuales (user_id, anio desc, mes desc);

-- ---------------------------------------------------------------------------
-- Instantánea inmutable del mes cerrado.
-- ---------------------------------------------------------------------------

create table public.cierres_mensuales (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  ciclo_id uuid references public.ciclos_mensuales (id) on delete set null,
  anio smallint not null check (anio between 2000 and 2100),
  mes smallint not null check (mes between 1 and 12),
  ajuste numeric(12, 2) not null default 0,
  ingreso_base numeric(12, 2) not null default 0 check (ingreso_base >= 0),
  ingresos_adicionales numeric(12, 2) not null default 0 check (ingresos_adicionales >= 0),
  total_ingresos numeric(12, 2) not null default 0,
  gastos_fijos numeric(12, 2) not null default 0 check (gastos_fijos >= 0),
  total_gastado numeric(12, 2) not null default 0 check (total_gastado >= 0),
  ahorro_real numeric(12, 2) not null default 0,
  ahorro_objetivo numeric(12, 2) not null default 0 check (ahorro_objetivo >= 0),
  objetivo_ahorro_pct numeric(5, 2) not null default 0 check (objetivo_ahorro_pct >= 0 and objetivo_ahorro_pct <= 100),
  distribucion jsonb not null default '[]'::jsonb,
  movimientos jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, anio, mes)
);

create index idx_cierres_user_periodo on public.cierres_mensuales (user_id, anio desc, mes desc);

alter table public.ciclos_mensuales enable row level security;
alter table public.cierres_mensuales enable row level security;

create policy "ciclos_all_own" on public.ciclos_mensuales
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "cierres_select_own" on public.cierres_mensuales
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "cierres_insert_own" on public.cierres_mensuales
  for insert to authenticated
  with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.ciclos_mensuales to authenticated;
grant select, insert on public.cierres_mensuales to authenticated;
