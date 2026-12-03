import { ahoraLima } from "@/lib/constants";

export type Periodo = { anio: number; mes: number };

export const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Setiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

export function nombreMes(mes: number) {
  return MESES[mes - 1] ?? "";
}

export function etiquetaPeriodo(periodo: Periodo) {
  return `${nombreMes(periodo.mes)} ${periodo.anio}`;
}

export function periodoDesdeFecha(fecha: string | null | undefined): Periodo | null {
  if (!fecha) return null;
  const [anio, mes] = fecha.split("-").map(Number);
  if (!anio || !mes || mes < 1 || mes > 12) return null;
  return { anio, mes };
}

export function compararPeriodo(a: Periodo, b: Periodo) {
  return a.anio * 12 + a.mes - (b.anio * 12 + b.mes);
}

export function periodoActual(fecha = new Date()): Periodo {
  const iso = ahoraLima(fecha).fecha;
  return periodoDesdeFecha(iso) ?? { anio: fecha.getFullYear(), mes: fecha.getMonth() + 1 };
}

/**
 * Primer ciclo al activar el historial.
 * Si el último movimiento es de un mes ya terminado, ese mes queda abierto para cerrarlo.
 * Si ya hay movimientos del mes en curso, el ciclo activo es el mes actual.
 */
export function periodoInicial(fechas: (string | null | undefined)[], actual: Periodo): Periodo {
  let ultimo: Periodo | null = null;
  for (const fecha of fechas) {
    const periodo = periodoDesdeFecha(fecha);
    if (!periodo || compararPeriodo(periodo, actual) > 0) continue;
    if (!ultimo || compararPeriodo(periodo, ultimo) > 0) ultimo = periodo;
  }
  if (ultimo && compararPeriodo(ultimo, actual) < 0) return ultimo;
  return actual;
}
