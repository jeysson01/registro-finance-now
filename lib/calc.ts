import { CATEGORIAS_ANILLO, INGRESO_ADICIONAL_ANILLO, normalizarCategoria, totalesVacios, type Categoria, type Expense } from "@/lib/types";

export type NivelPresupuesto = "verde" | "ambar" | "rojo";

export type Resumen = {
  ingreso: number;
  ingresoBase: number;
  ingresosAdicionales: number;
  gastosFijos: number;
  ahorroObjetivo: number;
  gastadoMes: number;
  saldoDisponible: number;
  diario: number;
  semanal: number;
  diasRestantes: number;
  diasDelMes: number;
  sePaso: boolean;
  nivel: NivelPresupuesto;
  tasaAhorroReal: number;
  tasaAhorroObjetivo: number;
};

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];

export function startOfDay(fecha: Date) {
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
}

export function diasDelMes(fecha: Date) {
  return new Date(fecha.getFullYear(), fecha.getMonth() + 1, 0).getDate();
}

/** Incluye el día de hoy. Nunca devuelve 0 para no dividir el saldo entre cero. */
export function diasRestantesDelMes(fecha: Date) {
  const ultimo = diasDelMes(fecha);
  const restantes = ultimo - fecha.getDate() + 1;
  return Math.max(restantes, 1);
}

export function esDelMes(fechaIso: string | null, ref: Date) {
  if (!fechaIso) return false;
  const [y, m] = fechaIso.split("-").map(Number);
  return y === ref.getFullYear() && m === ref.getMonth() + 1;
}

export function sumarIngresosDelMes(
  ingresos: { monto: number | null; fecha: string | null }[],
  ref = new Date()
) {
  return ingresos.reduce((sum, ingreso) => {
    if (!esDelMes(ingreso.fecha, ref)) return sum;
    return sum + (Number(ingreso.monto) || 0);
  }, 0);
}

export function sumarIngresosTotales(ingresos: { monto: number | null }[]) {
  return ingresos.reduce((sum, ingreso) => sum + (Number(ingreso.monto) || 0), 0);
}

export function calcularResumen(input: {
  ingreso: number;
  ingresosAdicionales?: number;
  gastosFijos: number;
  objetivoAhorroPct: number;
  gastadoMes: number;
  fecha?: Date;
}): Resumen {
  const fecha = input.fecha ?? new Date();
  const ingresoBase = Number(input.ingreso) || 0;
  const adicionales = Number(input.ingresosAdicionales) || 0;
  const ingreso = ingresoBase + adicionales;
  const gastosFijos = Number(input.gastosFijos) || 0;
  const pct = Number(input.objetivoAhorroPct) || 0;
  const gastadoMes = Number(input.gastadoMes) || 0;
  const ahorroObjetivo = ingreso * (pct / 100);
  const saldoDisponible = ingreso - gastosFijos - ahorroObjetivo - gastadoMes;
  const diasRestantes = diasRestantesDelMes(fecha);
  const dias = diasDelMes(fecha);
  const diario = Math.max(0, saldoDisponible / diasRestantes);
  const semanal = diario * 7;
  const sePaso = saldoDisponible < 0;

  const presupuestoVariable = ingreso - gastosFijos - ahorroObjetivo;
  const diarioBase = presupuestoVariable > 0 ? presupuestoVariable / dias : 0;
  const ratio = diarioBase > 0 ? diario / diarioBase : saldoDisponible > 0 ? 1 : 0;

  let nivel: NivelPresupuesto = "verde";
  if (sePaso || ratio < 0.2) nivel = "rojo";
  else if (ratio < 0.5) nivel = "ambar";

  const ahorroRealMonto = ingreso - gastosFijos - gastadoMes;
  const tasaAhorroReal = ingreso > 0 ? (ahorroRealMonto / ingreso) * 100 : 0;

  return {
    ingreso,
    ingresoBase,
    ingresosAdicionales: adicionales,
    gastosFijos,
    ahorroObjetivo,
    gastadoMes,
    saldoDisponible,
    diario,
    semanal,
    diasRestantes,
    diasDelMes: dias,
    sePaso,
    nivel,
    tasaAhorroReal,
    tasaAhorroObjetivo: pct,
  };
}

function esGastoContable(e: { tipo?: string | null; estado_comprobante?: string | null }) {
  return e.tipo !== "ingreso" && e.estado_comprobante !== "fallido";
}

/** Suma de gastos con la fecha indicada (YYYY-MM-DD). No incluye otros días del mes. */
export function sumarGastosEnFecha(
  expenses: Pick<Expense, "monto" | "fecha" | "tipo" | "estado_comprobante">[],
  fechaIso: string
) {
  return expenses.reduce((sum, e) => {
    if (!esGastoContable(e) || e.fecha !== fechaIso) return sum;
    return sum + (Number(e.monto) || 0);
  }, 0);
}

/**
 * Límite fijo del día = saldo antes de los gastos con fecha de hoy / días restantes.
 * El restante es el diario actual, que sí baja al registrar gastos de hoy.
 */
export function presupuestoDelDia(input: {
  ingreso: number;
  ingresosAdicionales?: number;
  gastosFijos: number;
  objetivoAhorroPct: number;
  gastadoMes: number;
  gastadoHoy: number;
  fecha?: Date;
}) {
  const gastadoHoy = Math.max(0, Number(input.gastadoHoy) || 0);
  const gastadoAntes = Math.max(0, (Number(input.gastadoMes) || 0) - gastadoHoy);
  const base = {
    ingreso: input.ingreso,
    ingresosAdicionales: input.ingresosAdicionales,
    gastosFijos: input.gastosFijos,
    objetivoAhorroPct: input.objetivoAhorroPct,
    fecha: input.fecha,
  };
  const limiteFijo = calcularResumen({ ...base, gastadoMes: gastadoAntes }).diario;
  const restante = calcularResumen({ ...base, gastadoMes: input.gastadoMes }).diario;
  return {
    limiteFijo,
    restante,
    gastadoHoy,
    superoLimite: gastadoHoy > limiteFijo,
  };
}

export function sumarGastosDelMes(expenses: Pick<Expense, "monto" | "fecha" | "tipo" | "estado_comprobante">[], ref = new Date()) {
  return expenses.reduce((sum, e) => {
    if (!esGastoContable(e)) return sum;
    if (!esDelMes(e.fecha, ref)) return sum;
    return sum + (Number(e.monto) || 0);
  }, 0);
}

export function sumarGastosTotales(expenses: Pick<Expense, "monto" | "tipo" | "estado_comprobante">[]) {
  return expenses.reduce((sum, e) => {
    if (!esGastoContable(e)) return sum;
    return sum + (Number(e.monto) || 0);
  }, 0);
}

export function sumarPorCategoria(
  expenses: {
    monto: number | null;
    fecha: string | null;
    tipo: Expense["tipo"];
    categoria: string | null;
    estado_comprobante: Expense["estado_comprobante"];
  }[],
  ref = new Date()
): Record<Categoria, number> {
  const totales = totalesVacios();
  for (const e of expenses) {
    if (!esGastoContable(e)) continue;
    const categoria = normalizarCategoria(e.categoria);
    if (!esDelMes(e.fecha, ref) || !categoria) continue;
    totales[categoria] += Number(e.monto) || 0;
  }
  return totales;
}

export function sumarPorCategoriaTotal(
  expenses: {
    monto: number | null;
    tipo: Expense["tipo"];
    categoria: string | null;
    estado_comprobante: Expense["estado_comprobante"];
  }[]
): Record<Categoria, number> {
  const totales = totalesVacios();
  for (const e of expenses) {
    if (!esGastoContable(e)) continue;
    const categoria = normalizarCategoria(e.categoria);
    if (!categoria) continue;
    totales[categoria] += Number(e.monto) || 0;
  }
  return totales;
}

export type SegmentoIngreso = {
  nombre: (typeof CATEGORIAS_ANILLO)[number] | typeof INGRESO_ADICIONAL_ANILLO;
  monto: number;
};

/**
 * El anillo usa el mismo monto de gastos fijos que la tarjeta.
 * El tramo amarillo es solo lo registrado con «Ingreso adicional».
 */
export function distribucionDelIngreso(input: {
  ingreso: number;
  gastosFijos: number;
  ingresosAdicionales?: number;
  porCategoria: Record<Categoria, number>;
}): { segmentos: SegmentoIngreso[]; saldo: number } {
  const segmentos: SegmentoIngreso[] = [
    ...CATEGORIAS_ANILLO.map((nombre) => ({
      nombre,
      monto:
        nombre === "Gastos fijos"
          ? Math.max(0, Number(input.gastosFijos) || 0)
          : Math.max(0, input.porCategoria[nombre] || 0),
    })),
    { nombre: INGRESO_ADICIONAL_ANILLO, monto: Math.max(0, Number(input.ingresosAdicionales) || 0) },
  ];
  const usado = segmentos.reduce((sum, item) => sum + item.monto, 0);
  const saldo = Math.max(0, (Number(input.ingreso) || 0) - usado);
  return { segmentos, saldo };
}

function normalizarClave(detalle: string | null, destinatario: string | null) {
  const raw = (detalle || destinatario || "").trim().toLowerCase();
  return raw.replace(/\s+/g, " ");
}

export type Fuga = {
  clave: string;
  veces: number;
  total: number;
  detalle: string;
};

/** Micro-gastos < S/ 15 repetidos 3+ veces en el mes, mismo detalle o destinatario. */
export function detectarFugas(
  expenses: Pick<Expense, "monto" | "fecha" | "tipo" | "detalle" | "destinatario" | "moneda" | "estado_comprobante">[],
  ref = new Date()
): Fuga[] {
  const grupos = new Map<string, Fuga>();
  for (const e of expenses) {
    if (!esGastoContable(e)) continue;
    if (e.moneda && e.moneda !== "PEN") continue;
    if (!esDelMes(e.fecha, ref)) continue;
    const monto = Number(e.monto) || 0;
    if (monto <= 0 || monto >= 15) continue;
    const clave = normalizarClave(e.detalle, e.destinatario);
    if (!clave) continue;
    const prev = grupos.get(clave) ?? { clave, veces: 0, total: 0, detalle: e.detalle || e.destinatario || clave };
    prev.veces += 1;
    prev.total += monto;
    grupos.set(clave, prev);
  }
  return [...grupos.values()].filter((g) => g.veces >= 3).sort((a, b) => b.total - a.total);
}

function etiquetaDia(fecha: Date) {
  const d = String(fecha.getDate()).padStart(2, "0");
  return `${d}-${MESES_CORTOS[fecha.getMonth()]}.`;
}

function isoLocal(fecha: Date) {
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, "0");
  const d = String(fecha.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Lunes de la semana calendario que contiene la fecha. */
export function lunesDeLaSemana(fecha: Date) {
  const dia = startOfDay(fecha);
  const distancia = (dia.getDay() + 6) % 7;
  dia.setDate(dia.getDate() - distancia);
  return dia;
}

export function etiquetaRango(inicio: Date, fin: Date) {
  return `${etiquetaDia(inicio)} - ${etiquetaDia(fin)}`;
}

export type PuntoSemana = { semana: string; monto: number; inicio: string; fin: string };
export type PuntoDia = { fecha: string; dia: string; monto: number };

export function serieSemanal(
  expenses: Pick<Expense, "fecha" | "monto" | "tipo" | "estado_comprobante">[],
  ref = new Date()
): PuntoSemana[] {
  const lunesActual = lunesDeLaSemana(ref);
  const puntos: PuntoSemana[] = [];
  for (let i = 6; i >= 0; i--) {
    const inicio = new Date(lunesActual);
    inicio.setDate(lunesActual.getDate() - i * 7);
    const fin = new Date(inicio);
    fin.setDate(inicio.getDate() + 6);
    const monto = expenses.reduce((sum, e) => {
      if (!esGastoContable(e) || !e.fecha) return sum;
      const f = startOfDay(new Date(`${e.fecha}T12:00:00`));
      if (f < inicio || f > fin) return sum;
      return sum + (Number(e.monto) || 0);
    }, 0);
    puntos.push({
      semana: etiquetaRango(inicio, fin),
      monto: Math.round(monto * 100) / 100,
      inicio: isoLocal(inicio),
      fin: isoLocal(fin),
    });
  }
  return puntos;
}

export function serieDiaria(
  expenses: Pick<Expense, "fecha" | "monto" | "tipo" | "estado_comprobante">[],
  ref = new Date()
): PuntoDia[] {
  const hoy = startOfDay(ref);
  const puntos: PuntoDia[] = [];
  for (let i = 6; i >= 0; i--) {
    const dia = new Date(hoy);
    dia.setDate(hoy.getDate() - i);
    const iso = `${dia.getFullYear()}-${String(dia.getMonth() + 1).padStart(2, "0")}-${String(dia.getDate()).padStart(2, "0")}`;
    const monto = expenses.reduce((sum, e) => {
      if (!esGastoContable(e)) return sum;
      if (e.fecha !== iso) return sum;
      return sum + (Number(e.monto) || 0);
    }, 0);
    puntos.push({
      fecha: etiquetaDia(dia),
      dia: iso,
      monto: Math.round(monto * 100) / 100,
    });
  }
  return puntos;
}
