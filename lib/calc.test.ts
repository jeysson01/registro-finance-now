import { describe, expect, it } from "vitest";
import { calcularResumen, detectarFugas, diasRestantesDelMes, distribucionDelIngreso, presupuestoDelDia, serieDiaria, serieSemanal, sumarPorCategoria } from "@/lib/calc";
import { periodoInicial } from "@/lib/periodo";
import { normalizarCategoria, totalesVacios } from "@/lib/types";

describe("calcularResumen", () => {
  const fecha = new Date(2026, 9, 16); // 16 oct 2026 → 16 días restantes (31-16+1)

  it("calcula saldo, diario y semanal", () => {
    const r = calcularResumen({
      ingreso: 5000,
      gastosFijos: 1500,
      objetivoAhorroPct: 30,
      gastadoMes: 400,
      fecha,
    });
    expect(r.ahorroObjetivo).toBe(1500);
    expect(r.saldoDisponible).toBe(1600);
    expect(r.diasRestantes).toBe(16);
    expect(r.diario).toBeCloseTo(100);
    expect(r.semanal).toBeCloseTo(700);
    expect(r.sePaso).toBe(false);
    expect(r.nivel).toBe("verde");
    expect(r.ingresoBase).toBe(5000);
    expect(r.ingresosAdicionales).toBe(0);
  });

  it("suma los ingresos adicionales y recalcula el ahorro sobre el total", () => {
    const r = calcularResumen({
      ingreso: 5000,
      ingresosAdicionales: 500,
      gastosFijos: 1500,
      objetivoAhorroPct: 30,
      gastadoMes: 400,
      fecha,
    });
    expect(r.ingreso).toBe(5500);
    expect(r.ahorroObjetivo).toBe(1650);
    expect(r.saldoDisponible).toBe(1950);
    expect(r.diario).toBeCloseTo(1950 / 16);
  });

  it("marca presupuesto excedido y deja el diario en cero", () => {
    const r = calcularResumen({
      ingreso: 3000,
      gastosFijos: 1200,
      objetivoAhorroPct: 30,
      gastadoMes: 2000,
      fecha,
    });
    expect(r.saldoDisponible).toBeLessThan(0);
    expect(r.diario).toBe(0);
    expect(r.semanal).toBe(0);
    expect(r.sePaso).toBe(true);
    expect(r.nivel).toBe("rojo");
  });

  it("baja a ámbar cuando queda entre 20% y 50% del ritmo diario", () => {
    // Presupuesto variable = 5000 - 1000 - 1500 = 2500. Diario base = 2500/31 ≈ 80.65
    // Saldo = 2500 - 2100 = 400. Diario actual = 400/16 = 25. Ratio ≈ 0.31 → ámbar
    const r = calcularResumen({
      ingreso: 5000,
      gastosFijos: 1000,
      objetivoAhorroPct: 30,
      gastadoMes: 2100,
      fecha,
    });
    expect(r.nivel).toBe("ambar");
  });

  it("nunca divide entre cero el último día del mes", () => {
    expect(diasRestantesDelMes(new Date(2026, 9, 31))).toBe(1);
  });
});

describe("fugas y series", () => {
  const ref = new Date(2026, 9, 16);

  it("agrupa microgastos repetidos bajo S/ 15", () => {
    const base = { tipo: "gasto" as const, moneda: "PEN" as const, estado_comprobante: "exitoso" as const, destinatario: null };
    const fugas = detectarFugas(
      [
        { ...base, monto: 8, fecha: "2026-10-01", detalle: "Café" },
        { ...base, monto: 7.5, fecha: "2026-10-03", detalle: "Café" },
        { ...base, monto: 9, fecha: "2026-10-10", detalle: "café" },
        { ...base, monto: 40, fecha: "2026-10-02", detalle: "Supermercado" },
        { ...base, monto: 5, fecha: "2026-10-04", detalle: "Propina" },
      ],
      ref
    );
    expect(fugas).toHaveLength(1);
    expect(fugas[0].clave).toBe("café");
    expect(fugas[0].veces).toBe(3);
    expect(fugas[0].total).toBeCloseTo(24.5);
  });

  it("arma 7 puntos diarios y semanales", () => {
    const dias = serieDiaria(
      [{ fecha: "2026-10-16", monto: 25, tipo: "gasto", estado_comprobante: "exitoso" }],
      ref
    );
    expect(dias).toHaveLength(7);
    expect(dias[6].monto).toBe(25);
    expect(dias[6].fecha).toBe("16-oct.");

    const semanas = serieSemanal(
      [{ fecha: "2026-10-16", monto: 40, tipo: "gasto", estado_comprobante: "exitoso" }],
      ref
    );
    expect(semanas).toHaveLength(7);
    expect(semanas[6].monto).toBe(40);
    expect(semanas[6].semana).toBe("12-oct. - 18-oct.");
  });

  it("cierra cada semana en domingo, empezando en lunes", () => {
    const semanas = serieSemanal(
      [
        { fecha: "2026-11-23", monto: 10, tipo: "gasto", estado_comprobante: "exitoso" },
        { fecha: "2026-11-29", monto: 5, tipo: "gasto", estado_comprobante: "exitoso" },
        { fecha: "2026-11-30", monto: 100, tipo: "gasto", estado_comprobante: "exitoso" },
        { fecha: "2026-11-16", monto: 7, tipo: "gasto", estado_comprobante: "exitoso" },
      ],
      new Date(2026, 10, 27)
    );
    expect(semanas.map((semana) => semana.semana)).toEqual([
      "12-oct. - 18-oct.",
      "19-oct. - 25-oct.",
      "26-oct. - 01-nov.",
      "02-nov. - 08-nov.",
      "09-nov. - 15-nov.",
      "16-nov. - 22-nov.",
      "23-nov. - 29-nov.",
    ]);
    expect(semanas[6].monto).toBe(15);
    expect(semanas[5].monto).toBe(7);
    expect(semanas[6].inicio).toBe("2026-11-23");
    expect(semanas[6].fin).toBe("2026-11-29");
  });
});

describe("anillo y ciclo", () => {
  it("usa el monto de la tarjeta de gastos fijos y deja fuera el ahorro", () => {
    const porCategoria = totalesVacios();
    porCategoria["Gastos fijos"] = 10;
    porCategoria["Ahorro / Inversión"] = 25;
    porCategoria["Variables necesarios"] = 86;
    const dist = distribucionDelIngreso({ ingreso: 5000, gastosFijos: 1320, porCategoria });
    expect(dist.segmentos.map((item) => item.nombre)).not.toContain("Ahorro / Inversión");
    expect(dist.segmentos.find((item) => item.nombre === "Gastos fijos")?.monto).toBe(1320);
    expect(dist.segmentos.find((item) => item.nombre === "Ingreso adicional")?.monto).toBe(0);
    expect(dist.saldo).toBe(5000 - 1320 - 86);

    const conExtra = distribucionDelIngreso({
      ingreso: 5200,
      gastosFijos: 1320,
      ingresosAdicionales: 200,
      porCategoria,
    });
    expect(conExtra.segmentos.find((item) => item.nombre === "Ingreso adicional")?.monto).toBe(200);
    expect(conExtra.saldo).toBe(5200 - 1320 - 86 - 200);
  });

  it("abre el mes anterior solo cuando todavía no hay movimientos del mes actual", () => {
    expect(periodoInicial(["2026-11-02"], { anio: 2026, mes: 11 })).toEqual({ anio: 2026, mes: 11 });
    expect(periodoInicial(["2026-11-20"], { anio: 2026, mes: 12 })).toEqual({ anio: 2026, mes: 11 });
    expect(periodoInicial(["2026-11-20", "2026-12-02"], { anio: 2026, mes: 12 })).toEqual({ anio: 2026, mes: 12 });
  });
});

describe("categorías y presupuesto diario", () => {
  it("mapea Caprichos y Fondo emergencia a las categorías nuevas", () => {
    expect(normalizarCategoria("Caprichos")).toBe("Discrecionales (Ocio)");
    expect(normalizarCategoria("Fondo emergencia")).toBe("Ahorro / Inversión");
    expect(normalizarCategoria("Gastos fijos")).toBe("Gastos fijos");
  });

  it("suma los registros antiguos en la categoría nueva", () => {
    const ref = new Date(2026, 9, 16);
    const totales = sumarPorCategoria(
      [
        { monto: 10, fecha: "2026-10-02", tipo: "gasto", categoria: "Caprichos", estado_comprobante: "exitoso" },
        { monto: 25, fecha: "2026-10-03", tipo: "gasto", categoria: "Fondo emergencia", estado_comprobante: "exitoso" },
        { monto: 5, fecha: "2026-10-04", tipo: "gasto", categoria: "Variables necesarios", estado_comprobante: "exitoso" },
      ],
      ref
    );
    expect(totales["Discrecionales (Ocio)"]).toBe(10);
    expect(totales["Ahorro / Inversión"]).toBe(25);
    expect(totales["Variables necesarios"]).toBe(5);
  });

  it("mantiene fijo el límite del día aunque suba el gasto de hoy", () => {
    const fecha = new Date(2026, 9, 16);
    const base = {
      ingreso: 5000,
      gastosFijos: 1500,
      objetivoAhorroPct: 30,
      fecha,
    };
    const antes = presupuestoDelDia({ ...base, gastadoMes: 400, gastadoHoy: 0 });
    const despues = presupuestoDelDia({ ...base, gastadoMes: 500, gastadoHoy: 100 });
    expect(antes.limiteFijo).toBeCloseTo(100);
    expect(despues.limiteFijo).toBeCloseTo(100);
    expect(despues.restante).toBeLessThan(antes.restante);
    expect(despues.gastadoHoy).toBe(100);
    expect(despues.superoLimite).toBe(false);

    const pasado = presupuestoDelDia({ ...base, gastadoMes: 400 + 200, gastadoHoy: 200 });
    expect(pasado.limiteFijo).toBeCloseTo(100);
    expect(pasado.superoLimite).toBe(true);
  });
});
