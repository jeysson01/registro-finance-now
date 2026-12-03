import { normalizarCategoria, type Categoria } from "@/lib/types";

const FIJOS = [
  /alquiler/,
  /renta/,
  /internet/,
  /movistar/,
  /claro/,
  /entel/,
  /bitel/,
  /win\b/,
  /netflix/,
  /spotify/,
  /disney/,
  /hbo/,
  /seguro/,
  /rimac/,
  /pac[ií]fico/,
  /colegio/,
  /universidad/,
  /sunat/,
  /predial/,
];

const VARIABLES = [
  /luz\b/,
  /enel/,
  /luz del sur/,
  /hidrandina/,
  /sedapal/,
  /\bagua\b/,
  /plaza vea/,
  /tottus/,
  /wong/,
  /metro/,
  /supermercado/,
  /mercado/,
  /uber/,
  /indrive/,
  /primax/,
  /grifo/,
  /rappi/,
  /pedidosya/,
];

const OCASIONALES = [
  /cl[ií]nica/,
  /hospital/,
  /farmacia/,
  /inkafarma/,
  /mifarma/,
  /emergencia/,
  /m[eé]dic/,
  /doctor/,
  /essalud/,
  /dental/,
  /laboratorio/,
];

const AHORRO = [/ahorro/, /inversi[oó]n/, /fondo de emergencia/, /fondo emergencia/];

const EMPRESA = [
  /\bs\.?a\.?c\.?\b/,
  /\be\.?i\.?r\.?l\.?\b/,
  /\bs\.?a\.?\b/,
  /\bsrl\b/,
  /oechsle/,
  /saga/,
  /ripley/,
  /falabella/,
  /restaurante/,
  /cine/,
];

const LISTAS = [FIJOS, VARIABLES, OCASIONALES, AHORRO, EMPRESA];

export function normalizarDestinatario(value: string | null | undefined) {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function esPersonaNatural(banco: string | null | undefined, destinatario: string | null | undefined) {
  const b = (banco ?? "").toLowerCase();
  if (!b.includes("yape") && !b.includes("plin")) return false;
  const nombre = (destinatario ?? "").trim();
  if (nombre.length < 5) return false;
  const norm = normalizarDestinatario(nombre);
  if (LISTAS.some((lista) => lista.some((r) => r.test(norm)))) {
    return false;
  }
  const partes = nombre.split(/\s+/).filter(Boolean);
  return partes.length >= 2 && partes.every((p) => /^[A-Za-zÁÉÍÓÚÑáéíóúñ.'-]+$/.test(p));
}

export function sugerirCategoria(texto: string): Categoria | null {
  const norm = normalizarDestinatario(texto);
  if (!norm) return null;
  if (AHORRO.some((r) => r.test(norm))) return "Ahorro / Inversión";
  if (OCASIONALES.some((r) => r.test(norm))) return "Ocasionales";
  if (VARIABLES.some((r) => r.test(norm))) return "Variables necesarios";
  if (FIJOS.some((r) => r.test(norm))) return "Gastos fijos";
  if (EMPRESA.some((r) => r.test(norm))) return "Discrecionales (Ocio)";
  return null;
}

export function resolverCategoria(input: {
  banco?: string | null;
  destinatario?: string | null;
  detalle?: string | null;
  sugerenciaModelo?: string | null;
  reglas?: { destinatario_norm: string; categoria: string }[];
}): { categoria: Categoria | null; pedirCategoria: boolean } {
  const clave = normalizarDestinatario(input.destinatario);
  const regla = clave ? input.reglas?.find((r) => r.destinatario_norm === clave) : undefined;
  const categoriaRegla = normalizarCategoria(regla?.categoria);
  if (categoriaRegla) return { categoria: categoriaRegla, pedirCategoria: false };

  const porTexto = sugerirCategoria(`${input.destinatario ?? ""} ${input.detalle ?? ""}`);
  if (porTexto) return { categoria: porTexto, pedirCategoria: false };

  const sugerida = normalizarCategoria(input.sugerenciaModelo);
  if (sugerida) return { categoria: sugerida, pedirCategoria: false };

  if (esPersonaNatural(input.banco, input.destinatario)) {
    return { categoria: null, pedirCategoria: true };
  }

  return { categoria: "Discrecionales (Ocio)", pedirCategoria: false };
}
