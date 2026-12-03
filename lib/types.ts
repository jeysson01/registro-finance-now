export const CATEGORIAS = [
  "Gastos fijos",
  "Variables necesarios",
  "Ocasionales",
  "Discrecionales (Ocio)",
  "Ahorro / Inversión",
] as const;
export type Categoria = (typeof CATEGORIAS)[number];

/** Tramos del anillo. El ahorro no ocupa un segmento: entra como ingreso adicional. */
export const CATEGORIAS_ANILLO = [
  "Gastos fijos",
  "Variables necesarios",
  "Ocasionales",
  "Discrecionales (Ocio)",
] as const satisfies readonly Categoria[];

/** Tramo del anillo que no es gasto. */
export const SALDO_DISPONIBLE = "Saldo disponible" as const;
export const COLOR_SALDO_DISPONIBLE = "#22C55E";

/** Lo que entra por el botón «Ingreso adicional». */
export const INGRESO_ADICIONAL_ANILLO = "Ingreso adicional" as const;
export const COLOR_INGRESO_ADICIONAL = "#FDE047";

export const CATEGORIA_COLOR: Record<Categoria, string> = {
  "Gastos fijos": "#EF4444",
  "Variables necesarios": "#F97316",
  "Ocasionales": "#EAB308",
  "Discrecionales (Ocio)": "#A855F7",
  "Ahorro / Inversión": "#3B82F6",
};

export const CATEGORIA_EJEMPLOS: Record<Categoria, string> = {
  "Gastos fijos": "Alquiler, recibos, suscripciones, préstamos",
  "Variables necesarios": "Supermercado, comida, transporte, luz/agua",
  "Ocasionales": "Médico, reparaciones, imprevistos, regalos",
  "Discrecionales (Ocio)": "Salidas, restaurantes, compras no esenciales, gustos",
  "Ahorro / Inversión": "Ahorro mensual, metas, fondo emergencia",
};

const CATEGORIA_LEGACY: Record<string, Categoria> = {
  Caprichos: "Discrecionales (Ocio)",
  "Fondo emergencia": "Ahorro / Inversión",
};

export function etiquetaCategoria(categoria: Categoria) {
  return `${categoria} (${CATEGORIA_EJEMPLOS[categoria]})`;
}

export function normalizarCategoria(value: string | null | undefined): Categoria | null {
  if (!value) return null;
  if ((CATEGORIAS as readonly string[]).includes(value)) return value as Categoria;
  return CATEGORIA_LEGACY[value] ?? null;
}

export function totalesVacios(): Record<Categoria, number> {
  return {
    "Gastos fijos": 0,
    "Variables necesarios": 0,
    Ocasionales: 0,
    "Discrecionales (Ocio)": 0,
    "Ahorro / Inversión": 0,
  };
}

export type Profile = {
  id: string;
  nombre: string;
  avatar_url: string | null;
  ingreso_mensual: number;
  objetivo_ahorro_pct: number;
  onboarding_completo: boolean;
};

export type GastoFijo = {
  id: string;
  user_id: string;
  nombre: string;
  monto: number;
};

export type MetaAhorro = {
  id: string;
  user_id: string;
  nombre: string;
  objetivo: number;
  actual: number;
};

export type Expense = {
  id: string;
  user_id: string;
  fecha: string | null;
  hora: string | null;
  categoria: Categoria | null;
  detalle: string | null;
  banco: string | null;
  monto: number | null;
  moneda: "PEN" | "USD";
  numero_operacion: string | null;
  destinatario: string | null;
  remitente: string | null;
  imagen_url: string | null;
  estado_revision: "confirmado" | "pendiente";
  confianza: number | null;
  tipo: "gasto" | "ingreso";
  estado_comprobante: "exitoso" | "fallido" | null;
  aplicado_a_ingreso: boolean;
  created_at: string;
};

export type IngresoAdicional = {
  id: string;
  user_id: string;
  fecha: string | null;
  hora: string | null;
  monto: number;
  detalle: string | null;
  origen: string | null;
  created_at: string;
};

export type ReglaCategoria = {
  id: string;
  user_id: string;
  destinatario_norm: string;
  categoria: Categoria;
};

export type CicloMensual = {
  id: string;
  user_id: string;
  anio: number;
  mes: number;
  estado: "abierto" | "cerrado";
  ingreso_base: number;
  cerrado_at: string | null;
  created_at: string;
};

export type MovimientoCierre = {
  fecha: string | null;
  hora: string | null;
  tipo: "gasto" | "ingreso";
  categoria: string | null;
  detalle: string | null;
  banco: string | null;
  monto: number;
  destinatario: string | null;
};

export type SegmentoCierre = {
  nombre: string;
  monto: number;
};

export type CierreMensual = {
  id: string;
  user_id: string;
  ciclo_id: string | null;
  anio: number;
  mes: number;
  ajuste: number;
  ingreso_base: number;
  ingresos_adicionales: number;
  total_ingresos: number;
  gastos_fijos: number;
  total_gastado: number;
  ahorro_real: number;
  ahorro_objetivo: number;
  objetivo_ahorro_pct: number;
  distribucion: SegmentoCierre[];
  movimientos: MovimientoCierre[];
  created_at: string;
};
