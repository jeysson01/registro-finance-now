"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { AlertTriangle, BarChart3, Camera, History, LayoutDashboard, Loader2, Plus, Receipt, X } from "lucide-react";
import { UserMenu } from "@/components/auth/UserMenu";
import { Onboarding } from "@/components/auth/Onboarding";
import { createClient } from "@/lib/supabase/client";
import { calcularResumen, detectarFugas, esDelMes, presupuestoDelDia, serieDiaria, serieSemanal, sumarGastosDelMes, sumarGastosEnFecha, sumarGastosTotales, sumarIngresosDelMes, sumarIngresosTotales, sumarPorCategoria, sumarPorCategoriaTotal } from "@/lib/calc";
import { normalizarDestinatario } from "@/lib/categorize";
import { ahoraLima, normalizarBanco, ORIGENES, type Origen } from "@/lib/constants";
import { descargarCierreExcel } from "@/lib/excel";
import { asCiclo, asCierre, asExpense, asGastoFijo, asMeta, asProfile } from "@/lib/normalize";
import { compararPeriodo, periodoActual, type Periodo } from "@/lib/periodo";
import { armarCierre } from "@/lib/reporte-cierre";
import { CATEGORIA_COLOR, CATEGORIA_EJEMPLOS, CATEGORIAS_ANILLO, etiquetaCategoria, normalizarCategoria, type Categoria, type CicloMensual, type CierreMensual, type Expense, type GastoFijo, type IngresoAdicional, type MetaAhorro, type Profile } from "@/lib/types";
import { formatMoney, formatSoles } from "@/lib/utils";
import type { ComprobanteAnalizado } from "@/lib/gemini-comprobantes";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { OrigenSelect } from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { DineroSeguro } from "@/components/dashboard/DineroSeguro";
import { KpiGrid } from "@/components/dashboard/KpiGrid";
import { DistribucionAnillo } from "@/components/dashboard/DistribucionAnillo";
import { MetasAhorro } from "@/components/dashboard/MetasAhorro";
import { GastosSemana } from "@/components/dashboard/GastosSemana";
import { GastosDiarios } from "@/components/dashboard/GastosDiarios";
import { GastosFuga } from "@/components/dashboard/GastosFuga";
import { TablaGastos } from "@/components/dashboard/TablaGastos";
import { ListaIngresos } from "@/components/dashboard/ListaIngresos";
import { CierreMesModal } from "@/components/dashboard/CierreMesModal";
import { HistorialCierres } from "@/components/dashboard/HistorialCierres";

export type Notice = {
  registrado?: string;
  id?: string;
  banco?: string;
  monto?: string;
  revisar?: string;
  categoria?: string;
  ingreso?: string;
  error?: string;
  offline?: string;
  proponer_ingreso?: string;
  detalle?: string;
  fecha?: string;
  hora?: string;
};

const ERRORES: Record<string, string> = {
  "sin-imagen": "No llegó ninguna imagen.",
  formato: "El archivo tiene que ser una imagen.",
  tamano: "La captura supera 8 MB.",
  storage: "No se pudo guardar la imagen en Storage. Revisa el bucket vouchers.",
  fallido: "El comprobante no está exitoso, así que no se registró.",
  duplicado: "Ese número de operación ya estaba registrado.",
  guardar: "No se pudo guardar el gasto.",
  "inicia-sesion": "Inicia sesión para registrar comprobantes.",
};

type Toast = { id: string; kind?: "gasto" | "ingreso"; banco: string; monto: string; text?: string };
type CapturaGastoPendiente = {
  fecha: string;
  hora: string;
  detalle: string;
  banco: string;
  monto: number;
  destinatario: string;
  moneda: "PEN" | "USD";
  numero_operacion: string | null;
  confianza: number;
};

export function Dashboard({
  demo,
  userId,
  profile: initialProfile,
  gastosFijos: initialFijos,
  metas: initialMetas,
  expenses: initialExpenses,
  ingresosAdicionales: initialIngresos,
  ciclos: initialCiclos,
  cierres: initialCierres,
  periodosListos = true,
  notice,
  tab = "resumen",
}: {
  demo: boolean;
  userId: string | null;
  profile: Profile;
  gastosFijos: GastoFijo[];
  metas: MetaAhorro[];
  expenses: Expense[];
  ingresosAdicionales: IngresoAdicional[];
  ciclos: CicloMensual[];
  cierres: CierreMensual[];
  periodosListos?: boolean;
  notice: Notice;
  tab?: "resumen" | "analisis" | "movimientos" | "historial";
}) {
  const router = useRouter();
  const [profile, setProfile] = useState(initialProfile);
  const [fijos, setFijos] = useState(initialFijos);
  const [metas, setMetas] = useState(initialMetas);
  const [expenses, setExpenses] = useState(initialExpenses);
  const [ingresos, setIngresos] = useState(initialIngresos);
  const [ciclos, setCiclos] = useState(initialCiclos);
  const [cierres, setCierres] = useState(initialCierres);
  const [showExtra, setShowExtra] = useState(false);
  const [editIngreso, setEditIngreso] = useState<IngresoAdicional | null>(null);
  const [propuesta, setPropuesta] = useState<IngresoAdicional | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showIngreso, setShowIngreso] = useState(false);
  const [showFijos, setShowFijos] = useState(false);
  const [showMeta, setShowMeta] = useState(false);
  const [aportar, setAportar] = useState<MetaAhorro | null>(null);
  const [analizandoTipo, setAnalizandoTipo] = useState<"gasto" | "ingreso" | null>(null);
  const [alertaCaptura, setAlertaCaptura] = useState<string | null>(null);
  const [capturaPendiente, setCapturaPendiente] = useState<CapturaGastoPendiente | null>(null);
  const [alcanceResumen, setAlcanceResumen] = useState<"todos" | "mes">("todos");
  const [demoReady, setDemoReady] = useState(false);
  const gastoInputRef = useRef<HTMLInputElement | null>(null);
  const ingresoInputRef = useRef<HTMLInputElement | null>(null);
  const opened = useRef(false);

  useEffect(() => {
    if (!demo) return;
    try {
      const savedExpenses = window.localStorage.getItem("rf_demo_expenses_v1");
      if (savedExpenses) {
        const parsed = JSON.parse(savedExpenses) as Expense[];
        if (Array.isArray(parsed)) setExpenses(parsed.map((row) => asExpense(row)));
      }
      const savedIngresos = window.localStorage.getItem("rf_demo_ingresos_v1");
      if (savedIngresos) {
        const parsed = JSON.parse(savedIngresos) as IngresoAdicional[];
        if (Array.isArray(parsed)) {
          setIngresos(parsed.map((row) => ({ ...row, monto: Number(row.monto) || 0 })));
        }
      }
      const savedFijos = window.localStorage.getItem("rf_demo_fijos_v1");
      if (savedFijos) {
        const parsed = JSON.parse(savedFijos) as GastoFijo[];
        if (Array.isArray(parsed)) setFijos(parsed.map((row) => asGastoFijo(row)));
      }
      const savedMetas = window.localStorage.getItem("rf_demo_metas_v1");
      if (savedMetas) {
        const parsed = JSON.parse(savedMetas) as MetaAhorro[];
        if (Array.isArray(parsed)) setMetas(parsed.map((row) => asMeta(row)));
      }
      const savedProfile = window.localStorage.getItem("rf_demo_profile_v1");
      if (savedProfile) {
        const parsed = JSON.parse(savedProfile) as Partial<Profile>;
        if (parsed && typeof parsed === "object") setProfile(asProfile({ ...parsed, id: "demo" }));
      }
    } catch {
      /* ignora datos corruptos en almacenamiento local */
    } finally {
      setDemoReady(true);
    }
  }, [demo]);

  useEffect(() => {
    if (!demo || !demoReady) return;
    try {
      window.localStorage.setItem("rf_demo_expenses_v1", JSON.stringify(expenses));
      window.localStorage.setItem("rf_demo_ingresos_v1", JSON.stringify(ingresos));
      window.localStorage.setItem("rf_demo_fijos_v1", JSON.stringify(fijos));
      window.localStorage.setItem("rf_demo_metas_v1", JSON.stringify(metas));
      window.localStorage.setItem("rf_demo_profile_v1", JSON.stringify(profile));
    } catch {
      /* ignora errores de cuota en almacenamiento local */
    }
  }, [demo, demoReady, expenses, ingresos, fijos, metas, profile]);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (notice.registrado === "1" && notice.id) {
      setToast({ id: notice.id, banco: notice.banco || "Gasto", monto: notice.monto || "" });
    }
    if (notice.error) setBanner(ERRORES[notice.error] || "No se pudo registrar el comprobante.");
    if (notice.offline === "1") setBanner("Sin conexión. La captura quedó en cola y se enviará al volver internet.");
    const targetId = notice.revisar || notice.categoria;
    if (targetId) {
      const found = initialExpenses.find((e) => e.id === targetId);
      if (found) setEditing(found);
    }
    if (notice.proponer_ingreso === "1") {
      const actual = ahoraLima();
      setPropuesta({
        id: "propuesta",
        user_id: userId || "demo",
        fecha: notice.fecha || actual.fecha,
        hora: notice.hora || actual.hora,
        monto: Number(notice.monto) || 0,
        detalle: notice.detalle || "Ingreso",
        origen: notice.banco || null,
        created_at: new Date().toISOString(),
      });
    }
    if (!demo && (notice.registrado || notice.error || notice.offline || notice.proponer_ingreso)) router.replace("/");
  }, [demo, initialExpenses, notice, router, userId]);

  useEffect(() => {
    if (demo || !userId) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`expenses-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "expenses", filter: `user_id=eq.${userId}` }, async () => {
        const { data } = await supabase.from("expenses").select("*").order("created_at", { ascending: false });
        if (data) setExpenses((data as Expense[]).map((row) => asExpense(row)));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "ingresos_adicionales", filter: `user_id=eq.${userId}` }, async () => {
        const { data } = await supabase.from("ingresos_adicionales").select("*").order("created_at", { ascending: false });
        if (data) setIngresos(data as IngresoAdicional[]);
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [demo, userId]);

  useEffect(() => {
    setCiclos((prev) => (prev.length === 0 ? initialCiclos : prev));
    setCierres((prev) => (prev.length === 0 ? initialCierres : prev));
  }, [initialCiclos, initialCierres]);

  const hoy = ahoraLima().fecha;
  const fechaHoy = useMemo(() => {
    const [y, m, d] = hoy.split("-").map(Number);
    return new Date(y, m - 1, d);
  }, [hoy]);
  const actual = useMemo<Periodo>(() => {
    const [anio, mes] = hoy.split("-").map(Number);
    return { anio, mes };
  }, [hoy]);
  const cicloPorCerrar = useMemo(() => {
    return (
      ciclos
        .filter((ciclo) => ciclo.estado === "abierto" && compararPeriodo(ciclo, actual) < 0)
        .sort((a, b) => compararPeriodo(a, b))[0] ?? null
    );
  }, [ciclos, actual]);
  const cicloActivo = useMemo(
    () => ciclos.find((ciclo) => ciclo.estado === "abierto" && ciclo.anio === actual.anio && ciclo.mes === actual.mes) ?? null,
    [ciclos, actual]
  );
  const fechaRef = fechaHoy;
  const ingresoBase = cicloActivo ? Number(cicloActivo.ingreso_base) : Number(profile.ingreso_mensual);
  const expensesMes = useMemo(() => expenses.filter((expense) => esDelMes(expense.fecha, fechaRef)), [expenses, fechaRef]);
  const ingresosMes = useMemo(() => ingresos.filter((ingreso) => esDelMes(ingreso.fecha, fechaRef)), [ingresos, fechaRef]);
  const porCategoria = useMemo(
    () => (alcanceResumen === "mes" ? sumarPorCategoria(expensesMes, fechaRef) : sumarPorCategoriaTotal(expenses)),
    [alcanceResumen, expensesMes, expenses, fechaRef]
  );
  const gastadoResumen = useMemo(
    () => (alcanceResumen === "mes" ? sumarGastosDelMes(expensesMes, fechaRef) : sumarGastosTotales(expenses)),
    [alcanceResumen, expensesMes, expenses, fechaRef]
  );
  const ingresosResumen = useMemo(
    () => (alcanceResumen === "mes" ? sumarIngresosDelMes(ingresosMes, fechaRef) : sumarIngresosTotales(ingresos)),
    [alcanceResumen, ingresosMes, ingresos, fechaRef]
  );
  const resumenCierre = useMemo(() => {
    if (!cicloPorCerrar) return null;
    const ref = new Date(cicloPorCerrar.anio, cicloPorCerrar.mes - 1, 1);
    return {
      ingresosAdicionales: sumarIngresosDelMes(ingresos, ref),
      gastadoVariable: sumarGastosDelMes(expenses, ref),
      gastosFijos: fijos.reduce((sum, item) => sum + Number(item.monto), 0),
    };
  }, [cicloPorCerrar, ingresos, expenses, fijos]);
  const resumen = useMemo(() => {
    return calcularResumen({
      ingreso: ingresoBase,
      gastosFijos: fijos.reduce((s, g) => s + Number(g.monto), 0),
      objetivoAhorroPct: Number(profile.objetivo_ahorro_pct),
      ingresosAdicionales: ingresosResumen,
      gastadoMes: gastadoResumen,
      fecha: fechaRef,
    });
  }, [profile, fijos, ingresosResumen, gastadoResumen, fechaRef, ingresoBase]);
  const presupuesto = useMemo(() => {
    return presupuestoDelDia({
      ingreso: ingresoBase,
      gastosFijos: fijos.reduce((s, g) => s + Number(g.monto), 0),
      objetivoAhorroPct: Number(profile.objetivo_ahorro_pct),
      ingresosAdicionales: ingresosResumen,
      gastadoMes: gastadoResumen,
      gastadoHoy: sumarGastosEnFecha(expenses, hoy),
      fecha: fechaRef,
    });
  }, [profile, fijos, ingresosResumen, gastadoResumen, expenses, hoy, fechaRef, ingresoBase]);
  const reporteActual = useMemo<CierreMensual>(() => {
    const borrador = armarCierre({
      userId: userId || "demo",
      cicloId: cicloActivo?.id ?? "mes-actual",
      periodo: actual,
      ingresoBase,
      ajuste: 0,
      objetivoAhorroPct: Number(profile.objetivo_ahorro_pct),
      gastosFijos: fijos,
      expenses,
      ingresos,
    });
    return { ...borrador, id: "mes-actual", created_at: new Date().toISOString() };
  }, [userId, cicloActivo, actual, ingresoBase, profile.objetivo_ahorro_pct, fijos, expenses, ingresos]);

  const db = () => (demo ? null : createClient());

  async function guardarPerfil(next: Profile) {
    setProfile(next);
    const client = db();
    if (!client || !userId) return;
    await client.from("profiles").update({
      ingreso_mensual: next.ingreso_mensual,
      objetivo_ahorro_pct: next.objetivo_ahorro_pct,
      nombre: next.nombre,
    }).eq("id", userId);
    if (cicloActivo) {
      await client.from("ciclos_mensuales").update({ ingreso_base: next.ingreso_mensual }).eq("id", cicloActivo.id);
      setCiclos((prev) => prev.map((ciclo) => (ciclo.id === cicloActivo.id ? { ...ciclo, ingreso_base: next.ingreso_mensual } : ciclo)));
    }
  }

  async function abrirCicloSiFalta(ingreso: number) {
    if (demo || !userId || ciclos.length > 0) return;
    const client = db();
    if (!client) return;
    const periodo = periodoActual();
    const { data } = await client
      .from("ciclos_mensuales")
      .insert({ user_id: userId, anio: periodo.anio, mes: periodo.mes, estado: "abierto", ingreso_base: ingreso })
      .select("*")
      .single();
    if (data) setCiclos([asCiclo(data as CicloMensual)]);
  }

  async function cerrarMes(ajuste: number) {
    if (!cicloPorCerrar || !userId) throw new Error("No hay un mes pendiente de cierre.");
    const client = db();
    if (!client) throw new Error("Conecta Supabase para guardar el cierre.");
    const borrador = armarCierre({
      userId,
      cicloId: cicloPorCerrar.id,
      periodo: { anio: cicloPorCerrar.anio, mes: cicloPorCerrar.mes },
      ingresoBase: Number(cicloPorCerrar.ingreso_base),
      ajuste,
      objetivoAhorroPct: Number(profile.objetivo_ahorro_pct),
      gastosFijos: fijos,
      expenses,
      ingresos,
    });
    const inserted = await client.from("cierres_mensuales").insert(borrador).select("*").single();
    let row = inserted.data;
    if (!row) {
      const existing = await client
        .from("cierres_mensuales")
        .select("*")
        .eq("user_id", userId)
        .eq("anio", cicloPorCerrar.anio)
        .eq("mes", cicloPorCerrar.mes)
        .maybeSingle();
      row = existing.data;
      if (!row) throw new Error("No se pudo guardar el historial del mes.");
    }
    const cierre = asCierre(row as CierreMensual);
    const cerrado = await client
      .from("ciclos_mensuales")
      .update({ estado: "cerrado", cerrado_at: new Date().toISOString() })
      .eq("id", cicloPorCerrar.id);
    if (cerrado.error) throw new Error("El historial se guardó, pero el mes no quedó marcado como cerrado.");
    setCiclos((prev) => prev.map((ciclo) => (ciclo.id === cicloPorCerrar.id ? { ...ciclo, estado: "cerrado" } : ciclo)));
    setCierres((prev) => [cierre, ...prev.filter((item) => item.id !== cierre.id)]);
    await descargarCierreExcel(cierre);
  }

  async function abrirMes(ingreso: number) {
    if (!userId) throw new Error("Inicia sesión para abrir el mes.");
    const client = db();
    if (!client) throw new Error("Conecta Supabase para abrir el mes.");
    const periodo = periodoActual();
    const inserted = await client
      .from("ciclos_mensuales")
      .insert({ user_id: userId, anio: periodo.anio, mes: periodo.mes, estado: "abierto", ingreso_base: ingreso })
      .select("*")
      .single();
    let row = inserted.data;
    if (!row) {
      const updated = await client
        .from("ciclos_mensuales")
        .update({ estado: "abierto", ingreso_base: ingreso, cerrado_at: null })
        .eq("user_id", userId)
        .eq("anio", periodo.anio)
        .eq("mes", periodo.mes)
        .select("*")
        .single();
      row = updated.data;
      if (!row) throw new Error("No se pudo crear el ciclo del mes nuevo.");
    }
    await client.from("profiles").update({ ingreso_mensual: ingreso }).eq("id", userId);
    const ciclo = asCiclo(row as CicloMensual);
    setProfile((prev) => ({ ...prev, ingreso_mensual: ingreso }));
    setCiclos((prev) => [ciclo, ...prev.filter((item) => item.id !== ciclo.id)]);
  }

  async function aprender(destinatario: string | null, categoria: Categoria) {
    const clave = normalizarDestinatario(destinatario);
    if (!clave || !userId) return;
    const client = db();
    if (!client) return;
    await client.from("reglas_categoria").upsert(
      { user_id: userId, destinatario_norm: clave, categoria },
      { onConflict: "user_id,destinatario_norm" }
    );
  }

  async function guardarGasto(gasto: Expense) {
    setExpenses((prev) => prev.map((e) => (e.id === gasto.id ? gasto : e)));
    const client = db();
    if (!client) return;
    const { id, user_id: _user, created_at: _created, ...patch } = gasto;
    await client.from("expenses").update(patch).eq("id", id);
    if (gasto.categoria) await aprender(gasto.destinatario, gasto.categoria);
  }

  async function eliminarGasto(gasto: Expense) {
    setExpenses((prev) => prev.filter((e) => e.id !== gasto.id));
    const client = db();
    if (!client) return;
    await client.from("expenses").delete().eq("id", gasto.id);
  }

  async function guardarIngreso(input: { id?: string; fecha: string; hora: string; monto: number; detalle: string; origen: string }): Promise<string | null> {
    const hora = input.hora.length === 5 ? `${input.hora}:00` : input.hora;
    const client = db();
    if (input.id && input.id !== "propuesta") {
      setIngresos((prev) => prev.map((item) => (item.id === input.id ? { ...item, ...input, hora, monto: input.monto } : item)));
      if (client) {
        await client.from("ingresos_adicionales").update({
          fecha: input.fecha,
          hora,
          monto: input.monto,
          detalle: input.detalle || null,
          origen: input.origen || null,
        }).eq("id", input.id);
      }
      return input.id;
    }
    const local: IngresoAdicional = {
      id: crypto.randomUUID(),
      user_id: userId || "demo",
      fecha: input.fecha,
      hora,
      monto: input.monto,
      detalle: input.detalle || null,
      origen: input.origen || null,
      created_at: new Date().toISOString(),
    };
    setIngresos((prev) => [local, ...prev]);
    if (!client || !userId) return local.id;
    const { id: _id, ...row } = local;
    const { data, error } = await client.from("ingresos_adicionales").insert(row).select("*").single();
    if (data) {
      const saved = data as IngresoAdicional;
      setIngresos((prev) => prev.map((item) => (item.id === local.id ? saved : item)));
      return saved.id;
    }
    if (error) {
      setIngresos((prev) => prev.filter((item) => item.id !== local.id));
      setAlertaCaptura("No se pudo guardar el ingreso en la base de datos.");
      return null;
    }
    return local.id;
  }

  async function borrarIngreso(item: IngresoAdicional) {
    setIngresos((prev) => prev.filter((row) => row.id !== item.id));
    const client = db();
    if (client) await client.from("ingresos_adicionales").delete().eq("id", item.id);
  }

  async function agregarGasto(input: {
    fecha: string;
    hora: string;
    categoria: Categoria;
    detalle: string;
    banco: string;
    monto: number;
    destinatario: string;
    moneda?: "PEN" | "USD";
    numero_operacion?: string | null;
    confianza?: number;
    toastText?: string;
  }) {
    const moneda = input.moneda ?? "PEN";
    const row: Expense = {
      id: crypto.randomUUID(),
      user_id: userId || "demo",
      fecha: input.fecha,
      hora: input.hora.length === 5 ? `${input.hora}:00` : input.hora,
      categoria: input.categoria,
      detalle: input.detalle || null,
      banco: input.banco || "Manual",
      monto: input.monto,
      moneda,
      numero_operacion: input.numero_operacion ?? null,
      destinatario: input.destinatario || null,
      remitente: null,
      imagen_url: null,
      estado_revision: "confirmado",
      confianza: input.confianza ?? 1,
      tipo: "gasto",
      estado_comprobante: "exitoso",
      aplicado_a_ingreso: false,
      created_at: new Date().toISOString(),
    };
    setExpenses((prev) => [row, ...prev]);
    const client = db();
    if (!client || !userId) {
      setToast({
        id: row.id,
        kind: "gasto",
        banco: row.banco || "",
        monto: String(row.monto),
        text: input.toastText ?? "Gasto registrado",
      });
      return;
    }
    const { id: _localId, ...insertRow } = row;
    const { data, error } = await client.from("expenses").insert(insertRow).select("*").single();
    if (!error && data) {
      const saved = asExpense(data as Expense);
      setExpenses((prev) => prev.map((e) => (e.id === row.id ? saved : e)));
      setToast({
        id: saved.id,
        kind: "gasto",
        banco: row.banco || "",
        monto: String(row.monto),
        text: input.toastText ?? "Gasto registrado",
      });
    } else if (error) {
      setExpenses((prev) => prev.filter((e) => e.id !== row.id));
      const msg = error.code === "23505" ? "Ese número de operación ya estaba registrado." : "No se pudo guardar el gasto.";
      setAlertaCaptura(msg);
    }
  }

  async function procesarCaptura(file: File, tipo: "gasto" | "ingreso") {
    setAlertaCaptura(null);
    setBanner(null);
    setToast(null);
    setAnalizandoTipo(tipo);
    try {
      const formData = new FormData();
      formData.append("comprobante", file);

      const response = await fetch("/api/analizar", {
        method: "POST",
        body: formData,
      });

      const data = (await response.json()) as Partial<ComprobanteAnalizado> & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "No se pudo analizar el comprobante.");
      }

      const monto = Number(data.monto);
      if (!data.es_comprobante_valido || !Number.isFinite(monto) || monto <= 0) {
        throw new Error("La imagen no es un comprobante válido o no se pudo leer el monto. No se registró nada.");
      }

      const actualAhora = ahoraLima();
      const fechaValida =
        typeof data.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data.fecha.trim())
          ? data.fecha.trim()
          : actualAhora.fecha;
      const horaMatch =
        typeof data.hora === "string" ? data.hora.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/) : null;
      const horaValida = horaMatch
        ? `${horaMatch[1].padStart(2, "0")}:${horaMatch[2]}:${(horaMatch[3] ?? "00").padStart(2, "0")}`
        : `${actualAhora.hora}:00`;
      const bancoRaw = (data.banco_o_billetera || "").trim();
      const banco = !bancoRaw || bancoRaw === "Otro" ? "Efectivo / Otro" : bancoRaw;
      const titular = (data.titular_destino || "").trim();
      const numOp = (data.numero_operacion || "").trim();
      const moneda: "PEN" | "USD" = data.moneda === "USD" ? "USD" : "PEN";
      const confianza =
        data.confianza_lectura === "alta" ? 0.95 : data.confianza_lectura === "media" ? 0.75 : 0.5;

      if (tipo === "gasto") {
        const detalle = titular
          ? titular
          : numOp
            ? `Comprobante ${banco} (Op. ${numOp})`
            : `Comprobante ${banco}`;
        setCapturaPendiente({
          fecha: fechaValida,
          hora: horaValida,
          detalle,
          banco,
          monto,
          destinatario: titular,
          moneda,
          numero_operacion: numOp || null,
          confianza,
        });
      } else {
        const notaFecha = esDelMes(fechaValida, fechaRef) ? "" : ` (${fechaValida})`;
        const detalle = titular
          ? numOp
            ? `${titular} (Op. ${numOp})`
            : titular
          : numOp
            ? `Ingreso ${banco} (Op. ${numOp})`
            : `Ingreso ${banco}`;
        const savedId = await guardarIngreso({
          fecha: fechaValida,
          hora: horaValida,
          monto,
          detalle,
          origen: banco,
        });
        if (savedId) {
          setToast({
            id: savedId,
            kind: "ingreso",
            banco,
            monto: String(monto),
            text: `Ingreso adicional · ${banco} · ${formatMoney(monto, moneda)}${notaFecha}`,
          });
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Error al analizar el comprobante.";
      setAlertaCaptura(message);
    } finally {
      setAnalizandoTipo(null);
    }
  }

  const mes = format(new Date(), "MMMM 'de' yyyy", { locale: es });

  if (!demo && userId && !profile.onboarding_completo) {
    return (
      <Onboarding
        profile={profile}
        userId={userId}
        onDone={(next, nuevos) => {
          setProfile(next);
          if (nuevos.length) setFijos((prev) => [...prev, ...nuevos]);
          void abrirCicloSiFalta(next.ingreso_mensual);
        }}
      />
    );
  }

  return (
    <div className="mx-auto min-h-screen max-w-6xl px-4 pb-32 pt-6 sm:pb-24">
      <header className="mb-6 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Hola, {profile.nombre} 👋</h1>
          <p className="text-sm text-muted">Resumen financiero de {mes}</p>
        </div>
        {!demo && <UserMenu nombre={profile.nombre} avatarUrl={profile.avatar_url} />}
      </header>

      {banner && (
        <p className="mb-4 rounded-2xl border border-warning bg-warning-light px-4 py-3 text-sm text-warning-dark">{banner}</p>
      )}

      {!periodosListos && (
        <p className="mb-4 rounded-2xl border border-warning bg-warning-light px-4 py-3 text-sm text-warning-dark">
          Falta crear las tablas del cierre de mes. Ejecuta <span className="font-medium">supabase/migrations/20261127120000_cierres_mensuales.sql</span> en el SQL Editor de Supabase.
        </p>
      )}

      <nav className="sticky top-0 z-30 -mx-4 mb-6 overflow-x-auto border-b border-border bg-[#F9FAFB]/95 px-4 backdrop-blur" aria-hidden={Boolean(cicloPorCerrar)}>
        <div className="flex min-w-max gap-2 py-2">
          {(
            [
              ["resumen", "Resumen", LayoutDashboard],
              ["analisis", "Análisis", BarChart3],
              ["movimientos", "Movimientos", Receipt],
              ["historial", "Historial", History],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              disabled={Boolean(cicloPorCerrar)}
              onClick={() => router.replace(id === "resumen" ? "/" : `/?tab=${id}`, { scroll: false })}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ${
                tab === id ? "bg-black text-white" : "bg-white text-muted"
              }`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>
      </nav>

      {cicloPorCerrar && resumenCierre && (
        <CierreMesModal
          periodoCierre={cicloPorCerrar}
          periodoNuevo={actual}
          ingresoBase={Number(cicloPorCerrar.ingreso_base)}
          ingresosAdicionales={resumenCierre.ingresosAdicionales}
          gastosFijos={resumenCierre.gastosFijos}
          gastadoVariable={resumenCierre.gastadoVariable}
          onConfirmarCierre={cerrarMes}
          onConfirmarNuevo={abrirMes}
        />
      )}

      <div className={`space-y-6 ${cicloPorCerrar ? "pointer-events-none select-none blur-sm" : ""}`}>
        {tab === "resumen" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted">
                {alcanceResumen === "todos"
                  ? "Indicadores sincronizados con todos los movimientos registrados"
                  : `Mostrando solo movimientos de ${mes}`}
              </span>
              <div className="inline-flex rounded-full border border-border bg-white p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setAlcanceResumen("todos")}
                  className={`rounded-full px-3 py-1 font-medium transition-colors ${
                    alcanceResumen === "todos" ? "bg-black text-white" : "text-muted hover:text-foreground"
                  }`}
                >
                  Todos los movimientos
                </button>
                <button
                  type="button"
                  onClick={() => setAlcanceResumen("mes")}
                  className={`rounded-full px-3 py-1 font-medium transition-colors ${
                    alcanceResumen === "mes" ? "bg-black text-white" : "text-muted hover:text-foreground"
                  }`}
                >
                  Solo este mes
                </button>
              </div>
            </div>
            <DineroSeguro
              gastadoHoy={presupuesto.gastadoHoy}
              restante={presupuesto.restante}
              limiteFijo={presupuesto.limiteFijo}
              superoLimite={presupuesto.superoLimite}
            />
            <KpiGrid
              ingreso={resumen.ingreso}
              fijos={resumen.gastosFijos}
              gastado={resumen.gastadoMes}
              ahorro={resumen.ahorroObjetivo}
              detalleIngreso={`Base ${formatSoles(resumen.ingresoBase)} + adicionales ${formatSoles(resumen.ingresosAdicionales)}`}
              onIngreso={() => setShowIngreso(true)}
              onFijos={() => setShowFijos(true)}
            />
            <DistribucionAnillo
              ingreso={resumen.ingreso}
              ingresosAdicionales={resumen.ingresosAdicionales}
              gastosFijos={resumen.gastosFijos}
              ahorroObjetivo={resumen.ahorroObjetivo}
              porCategoria={porCategoria}
            />
          </>
        )}
        {tab === "analisis" && (
          <>
            <MetasAhorro metas={metas} onAdd={() => setShowMeta(true)} onDelete={(id) => void borrarMeta(id)} onAportar={setAportar} />
            <GastosDiarios data={serieDiaria(expenses, fechaRef)} />
            <GastosSemana data={serieSemanal(expenses, fechaRef)} />
          </>
        )}
        {tab === "movimientos" && (
          <>
            <GastosFuga fugas={detectarFugas(expensesMes, fechaRef)} />
            <TablaGastos expenses={expenses} fechaMes={fechaRef} onEdit={setEditing} onDelete={(g) => void eliminarGasto(g)} />
            <ListaIngresos items={ingresos} fechaMes={fechaRef} onEdit={setEditIngreso} onDelete={(item) => void borrarIngreso(item)} />
          </>
        )}
        {tab === "historial" && <HistorialCierres actual={reporteActual} cierres={cierres} />}
      </div>

      {!cicloPorCerrar && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-white/95 p-3 backdrop-blur">
          <input
            ref={gastoInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void procesarCaptura(file, "gasto");
            }}
          />
          <input
            ref={ingresoInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void procesarCaptura(file, "ingreso");
            }}
          />
          <div className="mx-auto grid max-w-6xl grid-cols-2 items-center gap-2 sm:flex sm:flex-nowrap">
            <Button
              type="button"
              disabled={analizandoTipo !== null}
              onClick={() => gastoInputRef.current?.click()}
              className="h-11 bg-black px-4 text-sm font-semibold text-white shadow-sm hover:bg-neutral-800 sm:flex-[2]"
            >
              {analizandoTipo === "gasto" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Analizando...
                </>
              ) : (
                <>
                  <Camera className="h-4 w-4 shrink-0" /> Subir captura gasto
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={analizandoTipo !== null}
              onClick={() => ingresoInputRef.current?.click()}
              className="h-11 border-2 border-emerald-500 bg-gradient-to-r from-emerald-50 to-amber-50 px-4 text-sm font-semibold text-emerald-950 shadow-sm hover:from-emerald-100 hover:to-amber-100 sm:flex-[2]"
            >
              {analizandoTipo === "ingreso" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Analizando...
                </>
              ) : (
                <>
                  <Camera className="h-4 w-4 shrink-0 text-emerald-700" /> Subir captura ingreso
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowAdd(true)}
              className="h-9 px-2.5 text-xs font-medium text-muted hover:text-foreground sm:flex-1"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" /> Agregar gasto manual
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowExtra(true)}
              className="h-9 border-emerald-200 px-2.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 sm:flex-1"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" /> Ingreso adicional manual
            </Button>
          </div>
        </div>
      )}

      {alertaCaptura && (
        <div
          role="alert"
          className="fixed bottom-28 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-start justify-between gap-3 rounded-2xl border border-danger bg-danger-light px-4 py-3 text-sm text-danger-dark shadow-lg sm:bottom-20"
        >
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{alertaCaptura}</span>
          </span>
          <button
            type="button"
            aria-label="Cerrar alerta"
            className="rounded-lg p-1 hover:bg-white/60"
            onClick={() => setAlertaCaptura(null)}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-28 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl bg-black px-4 py-3 text-sm text-white shadow-lg sm:bottom-20">
          <span>
            {toast.text ?? `${toast.banco} · ${toast.monto ? `${formatSoles(Number(toast.monto))} registrado` : "registrado"}`}
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => {
                if (toast.kind === "ingreso") {
                  const found = ingresos.find((i) => i.id === toast.id);
                  if (found) void borrarIngreso(found);
                } else {
                  const found = expenses.find((e) => e.id === toast.id);
                  if (found) void eliminarGasto(found);
                }
                setToast(null);
              }}
            >
              Deshacer
            </button>
            <button
              type="button"
              aria-label="Cerrar aviso"
              className="rounded-lg p-1 text-white/70 hover:text-white"
              onClick={() => setToast(null)}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <GastoForm
        open={showAdd}
        title="Agregar gasto"
        onOpenChange={setShowAdd}
        onSubmit={(values) => {
          void agregarGasto(values);
          setShowAdd(false);
        }}
      />

      {capturaPendiente && (
        <CapturaGastoModal
          captura={capturaPendiente}
          hoy={hoy}
          onClose={() => setCapturaPendiente(null)}
          onConfirm={({ categoria, fecha, hora, detalle }) => {
            const c = capturaPendiente;
            setCapturaPendiente(null);
            void agregarGasto({
              fecha,
              hora,
              categoria,
              detalle,
              banco: c.banco,
              monto: c.monto,
              destinatario: c.destinatario,
              moneda: c.moneda,
              numero_operacion: c.numero_operacion,
              confianza: c.confianza,
              toastText: `Gasto registrado · ${c.banco} · ${formatMoney(c.monto, c.moneda)} · ${categoria}`,
            });
          }}
        />
      )}

      {editing && (
        <GastoForm
          key={editing.id}
          open
          title={editing.estado_revision === "pendiente" ? "Revisar gasto" : "Editar gasto"}
          initial={editing}
          onOpenChange={(open) => !open && setEditing(null)}
          onSubmit={(values) => {
            void guardarGasto({
              ...editing,
              ...values,
              hora: values.hora || null,
              detalle: values.detalle || null,
              destinatario: values.destinatario || null,
              estado_revision: "confirmado",
            });
            setEditing(null);
          }}
          quick={editing.estado_revision === "pendiente" && !editing.categoria}
        />
      )}

      <IngresoExtraForm
        open={showExtra || Boolean(editIngreso) || Boolean(propuesta)}
        title={propuesta ? "¿Registrar como ingreso adicional?" : editIngreso ? "Editar ingreso" : "Ingreso adicional"}
        description={propuesta ? "Detectamos un abono. Si confirmas, se suma a tu ingreso del mes y no se guarda como gasto." : "Suma un bono, una venta o una propina."}
        initial={editIngreso || propuesta}
        onOpenChange={(open) => {
          if (open) return;
          setShowExtra(false);
          setEditIngreso(null);
          setPropuesta(null);
        }}
        onSubmit={(values) => {
          void guardarIngreso({ ...values, id: editIngreso?.id });
          setShowExtra(false);
          setEditIngreso(null);
          setPropuesta(null);
        }}
      />

      <Modal open={showIngreso} onOpenChange={setShowIngreso} title="Ingreso y meta de ahorro">
        <IngresoForm
          profile={profile}
          onSave={(next) => {
            void guardarPerfil(next);
            setShowIngreso(false);
          }}
        />
      </Modal>

      <Modal open={showFijos} onOpenChange={setShowFijos} title="Gastos fijos">
        <FijosForm
          items={fijos}
          onAdd={async (nombre, monto) => {
            const item: GastoFijo = { id: crypto.randomUUID(), user_id: userId || "demo", nombre, monto };
            setFijos((prev) => [...prev, item]);
            const client = db();
            if (client && userId) {
              const { data } = await client.from("gastos_fijos").insert({ user_id: userId, nombre, monto }).select("*").single();
              if (data) setFijos((prev) => prev.map((f) => (f.id === item.id ? (data as GastoFijo) : f)));
            }
          }}
          onDelete={async (id) => {
            setFijos((prev) => prev.filter((f) => f.id !== id));
            const client = db();
            if (client) await client.from("gastos_fijos").delete().eq("id", id);
          }}
        />
      </Modal>

      <Modal open={showMeta} onOpenChange={setShowMeta} title="Nueva meta">
        <MetaForm
          onSave={async (nombre, objetivo) => {
            const item: MetaAhorro = { id: crypto.randomUUID(), user_id: userId || "demo", nombre, objetivo, actual: 0 };
            setMetas((prev) => [...prev, item]);
            const client = db();
            if (client && userId) {
              const { data } = await client.from("metas_ahorro").insert({ user_id: userId, nombre, objetivo, actual: 0 }).select("*").single();
              if (data) setMetas((prev) => prev.map((m) => (m.id === item.id ? (data as MetaAhorro) : m)));
            }
            setShowMeta(false);
          }}
        />
      </Modal>

      <Modal open={Boolean(aportar)} onOpenChange={(open) => !open && setAportar(null)} title="Aportar a la meta">
        {aportar && (
          <AporteForm
            onSave={async (monto) => {
              const actual = Number(aportar.actual) + monto;
              setMetas((prev) => prev.map((m) => (m.id === aportar.id ? { ...m, actual } : m)));
              const client = db();
              if (client) await client.from("metas_ahorro").update({ actual }).eq("id", aportar.id);
              setAportar(null);
            }}
          />
        )}
      </Modal>
    </div>
  );

  async function borrarMeta(id: string) {
    setMetas((prev) => prev.filter((m) => m.id !== id));
    const client = db();
    if (client) await client.from("metas_ahorro").delete().eq("id", id);
  }
}

function GastoForm({
  open,
  title,
  initial,
  quick,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  title: string;
  initial?: Expense;
  quick?: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: { fecha: string; hora: string; categoria: Categoria; detalle: string; banco: string; monto: number; destinatario: string }) => void;
}) {
  const ahora = ahoraLima();
  const [fecha, setFecha] = useState(initial?.fecha || ahora.fecha);
  const [hora, setHora] = useState(initial?.hora?.slice(0, 5) || ahora.hora);
  const [categoria, setCategoria] = useState<Categoria>(normalizarCategoria(initial?.categoria) || "Discrecionales (Ocio)");
  const [detalle, setDetalle] = useState(initial?.detalle || "");
  const [banco, setBanco] = useState<Origen | "">(normalizarBanco(initial?.banco) || "");
  const [monto, setMonto] = useState(initial?.monto != null ? String(initial.monto) : "");
  const [destinatario, setDestinatario] = useState(initial?.destinatario || "");
  const [errores, setErrores] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    const actual = ahoraLima();
    setFecha(initial?.fecha || actual.fecha);
    setHora(initial?.hora?.slice(0, 5) || actual.hora);
    setCategoria(normalizarCategoria(initial?.categoria) || "Discrecionales (Ocio)");
    setDetalle(initial?.detalle || "");
    setBanco(normalizarBanco(initial?.banco) || "");
    setMonto(initial?.monto != null ? String(initial.monto) : "");
    setDestinatario(initial?.destinatario || "");
    setErrores({});
  }, [open, initial]);

  function validar(cat: Categoria = categoria) {
    const siguientes: Record<string, string> = {};
    if (!fecha) siguientes.fecha = "Elige la fecha.";
    if (!/^\d{2}:\d{2}/.test(hora)) siguientes.hora = "La hora debe tener formato HH:mm.";
    if (!cat) siguientes.categoria = "Elige una categoría.";
    const numero = Number(monto);
    if (!monto.trim() || !Number.isFinite(numero) || numero <= 0) siguientes.monto = "El monto debe ser mayor a 0.";
    if (!ORIGENES.includes(banco as Origen)) siguientes.banco = "Elige un origen de la lista.";
    setErrores(siguientes);
    return Object.keys(siguientes).length === 0;
  }

  const opcionesCategoria = (CATEGORIAS_ANILLO as readonly string[]).includes(categoria)
    ? CATEGORIAS_ANILLO
    : [categoria, ...CATEGORIAS_ANILLO];

  function send(cat: Categoria = categoria) {
    if (!validar(cat)) return;
    onSubmit({ fecha, hora: hora.slice(0, 5), categoria: cat, detalle, banco, monto: Number(monto), destinatario });
  }

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={title} description="Completa o corrige los datos del movimiento.">
      {quick && (
        <div className="mb-4 grid grid-cols-1 gap-2">
          <p className="text-sm text-muted">Elige la categoría con un toque:</p>
          {opcionesCategoria.map((c) => (
            <Button key={c} variant={c === categoria ? "default" : "outline"} onClick={() => send(c)}>
              {c}
            </Button>
          ))}
        </div>
      )}
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label>Fecha</Label>
            <Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required />
            {errores.fecha && <p className="mt-1 text-xs text-danger">{errores.fecha}</p>}
          </div>
          <div>
            <Label>Hora</Label>
            <Input type="time" value={hora} onChange={(e) => setHora(e.target.value)} required />
            {errores.hora && <p className="mt-1 text-xs text-danger">{errores.hora}</p>}
          </div>
        </div>
        <div>
          <Label>Categoría</Label>
          <Select value={categoria} onChange={(e) => setCategoria(e.target.value as Categoria)}>
            {opcionesCategoria.map((c) => (
              <option key={c} value={c}>
                {etiquetaCategoria(c)}
              </option>
            ))}
          </Select>
          {errores.categoria && <p className="mt-1 text-xs text-danger">{errores.categoria}</p>}
        </div>
        <div>
          <Label>Monto (S/)</Label>
          <Input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} required />
          {errores.monto && <p className="mt-1 text-xs text-danger">{errores.monto}</p>}
        </div>
        <div>
          <Label>Detalle</Label>
          <Input value={detalle} onChange={(e) => setDetalle(e.target.value)} />
        </div>
        <div>
          <Label>Origen / banco</Label>
          <OrigenSelect value={banco} onValueChange={(valor) => setBanco(valor as Origen)} options={ORIGENES} />
          {errores.banco && <p className="mt-1 text-xs text-danger">{errores.banco}</p>}
        </div>
        <div>
          <Label>Destinatario</Label>
          <Input value={destinatario} onChange={(e) => setDestinatario(e.target.value)} />
        </div>
        <Button type="submit" className="w-full">
          Guardar
        </Button>
      </form>
    </Modal>
  );
}

function IngresoForm({ profile, onSave }: { profile: Profile; onSave: (profile: Profile) => void }) {
  const [nombre, setNombre] = useState(profile.nombre);
  const [ingreso, setIngreso] = useState(String(profile.ingreso_mensual));
  const [pct, setPct] = useState(String(profile.objetivo_ahorro_pct));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ ...profile, nombre, ingreso_mensual: Number(ingreso) || 0, objetivo_ahorro_pct: Number(pct) || 0 });
      }}
    >
      <div>
        <Label>Nombre</Label>
        <Input value={nombre} onChange={(e) => setNombre(e.target.value)} />
      </div>
      <div>
        <Label>Ingreso mensual (S/)</Label>
        <Input inputMode="decimal" value={ingreso} onChange={(e) => setIngreso(e.target.value)} />
      </div>
      <div>
        <Label>Objetivo de ahorro (%)</Label>
        <Input inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} />
      </div>
      <Button type="submit" className="w-full">
        Guardar
      </Button>
    </form>
  );
}

function FijosForm({ items, onAdd, onDelete }: { items: GastoFijo[]; onAdd: (nombre: string, monto: number) => void; onDelete: (id: string) => void }) {
  const [nombre, setNombre] = useState("");
  const [monto, setMonto] = useState("");
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.id} className="flex items-center justify-between rounded-xl bg-background px-3 py-2 text-sm">
          <span>{item.nombre}</span>
          <span className="flex items-center gap-3">
            {formatSoles(Number(item.monto))}
            <button type="button" className="text-danger" onClick={() => onDelete(item.id)}>
              Quitar
            </button>
          </span>
        </div>
      ))}
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          onAdd(nombre, Number(monto) || 0);
          setNombre("");
          setMonto("");
        }}
      >
        <Input placeholder="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
        <Input placeholder="Monto" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} required />
        <Button type="submit" className="w-full">
          Agregar fijo
        </Button>
      </form>
    </div>
  );
}

function MetaForm({ onSave }: { onSave: (nombre: string, objetivo: number) => void }) {
  const [nombre, setNombre] = useState("");
  const [objetivo, setObjetivo] = useState("");
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(nombre, Number(objetivo) || 0);
      }}
    >
      <Input placeholder="Nombre de la meta" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
      <Input placeholder="Objetivo (S/)" inputMode="decimal" value={objetivo} onChange={(e) => setObjetivo(e.target.value)} required />
      <Button type="submit" className="w-full">
        Crear meta
      </Button>
    </form>
  );
}

function AporteForm({ onSave }: { onSave: (monto: number) => void }) {
  const [monto, setMonto] = useState("");
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(Number(monto) || 0);
      }}
    >
      <Input placeholder="Monto a aportar" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} required />
      <Button type="submit" className="w-full">
        Aportar
      </Button>
    </form>
  );
}

function IngresoExtraForm({
  open,
  title,
  description,
  initial,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  title: string;
  description?: string;
  initial?: IngresoAdicional | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: { fecha: string; hora: string; monto: number; detalle: string; origen: string }) => void;
}) {
  const actual = ahoraLima();
  const [fecha, setFecha] = useState(initial?.fecha || actual.fecha);
  const [hora, setHora] = useState(initial?.hora?.slice(0, 5) || actual.hora);
  const [monto, setMonto] = useState(initial?.monto ? String(initial.monto) : "");
  const [detalle, setDetalle] = useState(initial?.detalle || "");
  const [origen, setOrigen] = useState<Origen | "">(normalizarBanco(initial?.origen) || "");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const ahora = ahoraLima();
    setFecha(initial?.fecha || ahora.fecha);
    setHora(initial?.hora?.slice(0, 5) || ahora.hora);
    setMonto(initial?.monto ? String(initial.monto) : "");
    setDetalle(initial?.detalle || "");
    setOrigen(normalizarBanco(initial?.origen) || "");
    setError(null);
  }, [open, initial]);

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={title} description={description}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const numero = Number(monto);
          if (!fecha) {
            setError("Elige la fecha.");
            return;
          }
          if (!/^\d{2}:\d{2}/.test(hora)) {
            setError("La hora debe tener formato HH:mm.");
            return;
          }
          if (!Number.isFinite(numero) || numero <= 0) {
            setError("El monto debe ser mayor a 0.");
            return;
          }
          if (!ORIGENES.includes(origen as Origen)) {
            setError("Elige un origen de la lista.");
            return;
          }
          onSubmit({ fecha, hora: hora.slice(0, 5), monto: numero, detalle, origen });
        }}
      >
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label>Fecha</Label>
            <Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required />
          </div>
          <div>
            <Label>Hora</Label>
            <Input type="time" value={hora} onChange={(e) => setHora(e.target.value)} required />
          </div>
        </div>
        <div>
          <Label>Monto (S/)</Label>
          <Input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} required />
        </div>
        <div>
          <Label>Detalle</Label>
          <Input value={detalle} onChange={(e) => setDetalle(e.target.value)} placeholder="Venta, bono, propina…" />
        </div>
        <div>
          <Label>Origen</Label>
          <OrigenSelect value={origen} onValueChange={(valor) => setOrigen(valor as Origen)} options={ORIGENES} />
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button type="submit" className="w-full">
          {initial?.id === "propuesta" ? "Registrar ingreso" : "Guardar"}
        </Button>
      </form>
    </Modal>
  );
}

const CATEGORIAS_CAPTURA: readonly Categoria[] = [
  "Variables necesarios",
  "Discrecionales (Ocio)",
  "Ocasionales",
];

function CapturaGastoModal({
  captura,
  hoy,
  onClose,
  onConfirm,
}: {
  captura: CapturaGastoPendiente;
  hoy: string;
  onClose: () => void;
  onConfirm: (values: { categoria: Categoria; fecha: string; hora: string; detalle: string }) => void;
}) {
  const [fecha, setFecha] = useState(captura.fecha);
  const [hora, setHora] = useState(captura.hora.slice(0, 5));
  const [detalle, setDetalle] = useState(captura.detalle);

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Clasificar gasto detectado"
      description="Elige la categoría para registrarlo y actualizar tus indicadores."
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-xl border border-border bg-background px-3.5 py-2.5">
          <div>
            <p className="text-xs text-muted">{captura.banco}</p>
            <p className="text-sm font-medium">{detalle || "Comprobante"}</p>
          </div>
          <span className="text-lg font-bold">{formatMoney(captura.monto, captura.moneda)}</span>
        </div>

        <div className="space-y-2">
          <div>
            <Label>Detalle</Label>
            <Input value={detalle} onChange={(e) => setDetalle(e.target.value)} placeholder="Descripción del gasto" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="flex items-center justify-between">
                <Label>Fecha</Label>
                {fecha !== hoy && (
                  <button
                    type="button"
                    onClick={() => setFecha(hoy)}
                    className="text-xs font-medium text-info hover:underline"
                  >
                    Usar hoy
                  </button>
                )}
              </div>
              <Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </div>
            <div>
              <Label>Hora</Label>
              <Input type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-muted">Toca una categoría para guardar:</p>
          {CATEGORIAS_CAPTURA.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() =>
                onConfirm({
                  categoria: cat,
                  fecha: fecha || hoy,
                  hora: hora ? `${hora.slice(0, 5)}:00` : captura.hora,
                  detalle: detalle.trim() || captura.detalle,
                })
              }
              className="flex w-full items-start gap-3 rounded-xl border border-border bg-white px-3.5 py-2.5 text-left transition-colors hover:border-black hover:bg-background"
            >
              <span
                className="mt-1 h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: CATEGORIA_COLOR[cat] }}
              />
              <span>
                <span className="block text-sm font-semibold text-foreground">{cat}</span>
                <span className="block text-xs text-muted">{CATEGORIA_EJEMPLOS[cat]}</span>
              </span>
            </button>
          ))}
        </div>

        <Button type="button" variant="ghost" className="w-full text-muted" onClick={onClose}>
          Cancelar
        </Button>
      </div>
    </Modal>
  );
}
