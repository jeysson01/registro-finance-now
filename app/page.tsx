import { redirect } from "next/navigation";
import { Dashboard, type Notice } from "@/components/dashboard/Dashboard";
import { demoBundle } from "@/lib/demo-data";
import { asCiclo, asCierre, asExpense, asGastoFijo, asMeta, asProfile } from "@/lib/normalize";
import { periodoActual, periodoInicial } from "@/lib/periodo";
import { supabaseConfigurado } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { CicloMensual, CierreMensual, Expense, GastoFijo, IngresoAdicional, MetaAhorro } from "@/lib/types";

type Tab = "resumen" | "analisis" | "movimientos" | "historial";

function tabFrom(value: string | string[] | undefined): Tab {
  const tab = Array.isArray(value) ? value[0] : value;
  if (tab === "analisis" || tab === "movimientos" || tab === "historial") return tab;
  return "resumen";
}

export const dynamic = "force-dynamic";

function noticeFrom(searchParams: Record<string, string | string[] | undefined>): Notice {
  const one = (key: string) => {
    const value = searchParams[key];
    return Array.isArray(value) ? value[0] : value;
  };
  return {
    registrado: one("registrado"),
    id: one("id"),
    banco: one("banco"),
    monto: one("monto"),
    revisar: one("revisar"),
    categoria: one("categoria"),
    ingreso: one("ingreso"),
    proponer_ingreso: one("proponer_ingreso"),
    detalle: one("detalle"),
    fecha: one("fecha"),
    hora: one("hora"),
    error: one("error"),
    offline: one("offline"),
  };
}

export default async function Home({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const notice = noticeFrom(searchParams);
  const demo = !supabaseConfigurado();

  if (demo) {
    const sample = demoBundle();
    return (
      <Dashboard
        demo
        userId={null}
        profile={sample.profile}
        gastosFijos={sample.gastosFijos}
        metas={sample.metas}
        expenses={sample.expenses}
        ingresosAdicionales={[]}
        notice={notice}
        ciclos={[]}
        cierres={[]}
        periodosListos
        tab={tabFrom(searchParams.tab)}
      />
    );
  }

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  let { data: profileRow } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (!profileRow) {
    const meta = user.user_metadata ?? {};
    const nombre =
      (typeof meta.full_name === "string" && meta.full_name) ||
      (typeof meta.name === "string" && meta.name) ||
      user.email?.split("@")[0] ||
      "Usuario";
    const avatar =
      (typeof meta.avatar_url === "string" && meta.avatar_url) ||
      (typeof meta.picture === "string" && meta.picture) ||
      null;
    const created = await supabase
      .from("profiles")
      .insert({ id: user.id, nombre, avatar_url: avatar, ingreso_mensual: 0, objetivo_ahorro_pct: 30, onboarding_completo: false })
      .select("*")
      .single();
    profileRow = created.data;
  }

  const [fijosRes, metasRes, expensesRes, ingresosRes] = await Promise.all([
    supabase.from("gastos_fijos").select("*").eq("user_id", user.id).order("created_at"),
    supabase.from("metas_ahorro").select("*").eq("user_id", user.id).order("created_at"),
    supabase.from("expenses").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("ingresos_adicionales").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
  ]);

  const profile = asProfile({ ...(profileRow ?? {}), id: user.id });
  const expenses = (expensesRes.data ?? []).map((row) => asExpense(row as Expense));
  const ingresosAdicionales = (ingresosRes.data ?? []).map((row) => ({
    ...(row as IngresoAdicional),
    monto: Number((row as IngresoAdicional).monto) || 0,
  }));
  const periodos = profile.onboarding_completo
    ? await cargarPeriodos(supabase, user.id, profile.ingreso_mensual, [
        ...expenses.map((expense) => expense.fecha),
        ...ingresosAdicionales.map((ingreso) => ingreso.fecha),
      ])
    : { ciclos: [], cierres: [], listo: true };

  return (
    <Dashboard
      demo={false}
      userId={user.id}
      profile={profile}
      gastosFijos={(fijosRes.data ?? []).map((row) => asGastoFijo(row as GastoFijo))}
      metas={(metasRes.data ?? []).map((row) => asMeta(row as MetaAhorro))}
      expenses={expenses}
      ingresosAdicionales={ingresosAdicionales}
      ciclos={periodos.ciclos}
      cierres={periodos.cierres}
      periodosListos={periodos.listo}
      notice={notice}
      tab={tabFrom(searchParams.tab)}
    />
  );
}

async function cargarPeriodos(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  ingresoBase: number,
  fechas: (string | null)[]
) {
  const [ciclosRes, cierresRes] = await Promise.all([
    supabase.from("ciclos_mensuales").select("*").eq("user_id", userId).order("anio", { ascending: false }).order("mes", { ascending: false }),
    supabase.from("cierres_mensuales").select("*").eq("user_id", userId).order("anio", { ascending: false }).order("mes", { ascending: false }),
  ]);
  if (ciclosRes.error || cierresRes.error) return { ciclos: [] as CicloMensual[], cierres: [] as CierreMensual[], listo: false };

  let ciclos = (ciclosRes.data ?? []).map((row) => asCiclo(row as CicloMensual));
  if (ciclos.length === 0) {
    const periodo = periodoInicial(fechas, periodoActual());
    const inserted = await supabase
      .from("ciclos_mensuales")
      .insert({ user_id: userId, anio: periodo.anio, mes: periodo.mes, estado: "abierto", ingreso_base: ingresoBase })
      .select("*")
      .single();
    if (inserted.data) {
      ciclos = [asCiclo(inserted.data as CicloMensual)];
    } else {
      const again = await supabase.from("ciclos_mensuales").select("*").eq("user_id", userId);
      ciclos = (again.data ?? []).map((row) => asCiclo(row as CicloMensual));
    }
  }

  return {
    ciclos,
    cierres: (cierresRes.data ?? []).map((row) => asCierre(row as CierreMensual)),
    listo: true,
  };
}
