import {
  normalizarCategoria,
  type CicloMensual,
  type CierreMensual,
  type Expense,
  type GastoFijo,
  type MetaAhorro,
  type MovimientoCierre,
  type Profile,
  type ReglaCategoria,
  type SegmentoCierre,
} from "@/lib/types";

export function asProfile(row: Partial<Profile> & { id: string }): Profile {
  return {
    id: row.id,
    nombre: row.nombre || "Usuario",
    avatar_url: row.avatar_url ?? null,
    ingreso_mensual: Number(row.ingreso_mensual) || 0,
    objetivo_ahorro_pct: Number(row.objetivo_ahorro_pct ?? 30),
    onboarding_completo: Boolean(row.onboarding_completo),
  };
}

export function asGastoFijo(row: GastoFijo): GastoFijo {
  return { ...row, monto: Number(row.monto) || 0 };
}

export function asMeta(row: MetaAhorro): MetaAhorro {
  return { ...row, objetivo: Number(row.objetivo) || 0, actual: Number(row.actual) || 0 };
}

export function asExpense(row: Expense): Expense {
  return {
    ...row,
    monto: row.monto == null ? null : Number(row.monto),
    confianza: row.confianza == null ? null : Number(row.confianza),
    aplicado_a_ingreso: Boolean(row.aplicado_a_ingreso),
    categoria: normalizarCategoria(row.categoria),
    moneda: row.moneda === "USD" ? "USD" : "PEN",
    tipo: row.tipo === "ingreso" ? "ingreso" : "gasto",
    estado_revision: row.estado_revision === "pendiente" ? "pendiente" : "confirmado",
  };
}

export function asRegla(row: ReglaCategoria): ReglaCategoria {
  return { ...row, categoria: normalizarCategoria(row.categoria) ?? row.categoria };
}

export function asCiclo(row: CicloMensual): CicloMensual {
  return {
    ...row,
    anio: Number(row.anio),
    mes: Number(row.mes),
    ingreso_base: Number(row.ingreso_base) || 0,
    estado: row.estado === "cerrado" ? "cerrado" : "abierto",
    cerrado_at: row.cerrado_at ?? null,
  };
}

function asSegmentos(value: unknown): SegmentoCierre[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    const row = item as Partial<SegmentoCierre>;
    return { nombre: String(row.nombre ?? ""), monto: Number(row.monto) || 0 };
  });
}

function asMovimientos(value: unknown): MovimientoCierre[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    const row = item as Partial<MovimientoCierre>;
    return {
      fecha: row.fecha ?? null,
      hora: row.hora ?? null,
      tipo: row.tipo === "ingreso" ? "ingreso" : "gasto",
      categoria: row.categoria ?? null,
      detalle: row.detalle ?? null,
      banco: row.banco ?? null,
      monto: Number(row.monto) || 0,
      destinatario: row.destinatario ?? null,
    };
  });
}

export function asCierre(row: CierreMensual): CierreMensual {
  return {
    ...row,
    ciclo_id: row.ciclo_id ?? null,
    anio: Number(row.anio),
    mes: Number(row.mes),
    ajuste: Number(row.ajuste) || 0,
    ingreso_base: Number(row.ingreso_base) || 0,
    ingresos_adicionales: Number(row.ingresos_adicionales) || 0,
    total_ingresos: Number(row.total_ingresos) || 0,
    gastos_fijos: Number(row.gastos_fijos) || 0,
    total_gastado: Number(row.total_gastado) || 0,
    ahorro_real: Number(row.ahorro_real) || 0,
    ahorro_objetivo: Number(row.ahorro_objetivo) || 0,
    objetivo_ahorro_pct: Number(row.objetivo_ahorro_pct) || 0,
    distribucion: asSegmentos(row.distribucion),
    movimientos: asMovimientos(row.movimientos),
  };
}
