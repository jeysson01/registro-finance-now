-- Unifica las categorías de movimientos.
-- Caprichos → Discrecionales (Ocio)
-- Fondo emergencia → Ahorro / Inversión

update public.expenses
set categoria = 'Discrecionales (Ocio)'
where categoria = 'Caprichos';

update public.expenses
set categoria = 'Ahorro / Inversión'
where categoria = 'Fondo emergencia';

update public.reglas_categoria
set categoria = 'Discrecionales (Ocio)'
where categoria = 'Caprichos';

update public.reglas_categoria
set categoria = 'Ahorro / Inversión'
where categoria = 'Fondo emergencia';

alter table public.expenses drop constraint if exists expenses_categoria_check;
alter table public.expenses
  add constraint expenses_categoria_check
  check (
    categoria is null
    or categoria in (
      'Gastos fijos',
      'Variables necesarios',
      'Ocasionales',
      'Discrecionales (Ocio)',
      'Ahorro / Inversión'
    )
  );

alter table public.reglas_categoria drop constraint if exists reglas_categoria_categoria_check;
alter table public.reglas_categoria
  add constraint reglas_categoria_categoria_check
  check (
    categoria in (
      'Gastos fijos',
      'Variables necesarios',
      'Ocasionales',
      'Discrecionales (Ocio)',
      'Ahorro / Inversión'
    )
  );
