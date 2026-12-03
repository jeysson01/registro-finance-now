import { describe, expect, it } from "vitest";
import { armarCierre, hojasDelCierre, nombreReporte } from "@/lib/reporte-cierre";

describe("reporte de cierre", () => {
  it("guarda el ahorro real y arma las tres hojas del Excel", () => {
    const cierre = armarCierre({
      userId: "user",
      cicloId: "ciclo",
      periodo: { anio: 2026, mes: 11 },
      ingresoBase: 5000,
      ajuste: -120,
      objetivoAhorroPct: 30,
      gastosFijos: [{ id: "f", user_id: "user", nombre: "Alquiler", monto: 1320 }],
      expenses: [
        {
          id: "e",
          user_id: "user",
          fecha: "2026-11-10",
          hora: "10:00:00",
          categoria: "Variables necesarios",
          detalle: "Mercado",
          banco: "BCP",
          monto: 80,
          moneda: "PEN",
          numero_operacion: null,
          destinatario: "Mercado",
          remitente: null,
          imagen_url: null,
          estado_revision: "confirmado",
          confianza: 1,
          tipo: "gasto",
          estado_comprobante: "exitoso",
          aplicado_a_ingreso: false,
          created_at: "2026-11-10T10:00:00Z",
        },
      ],
      ingresos: [
        {
          id: "i",
          user_id: "user",
          fecha: "2026-11-12",
          hora: "18:00:00",
          monto: 200,
          detalle: "Horas extra",
          origen: "BCP",
          created_at: "2026-11-12T18:00:00Z",
        },
      ],
    });

    expect(cierre.total_ingresos).toBe(5080);
    expect(cierre.total_gastado).toBe(1400);
    expect(cierre.ahorro_real).toBe(3680);
    expect(cierre.distribucion.find((item) => item.nombre === "Gastos fijos")?.monto).toBe(1320);
    expect(cierre.distribucion.some((item) => item.nombre === "Ahorro / Inversión")).toBe(false);
    expect(cierre.movimientos).toHaveLength(2);

    const hojas = hojasDelCierre(cierre);
    expect(hojas.resumen[1]).toEqual(["Mes", "Noviembre 2026"]);
    expect(hojas.distribucion[0]).toEqual(["Categoría", "Monto (S/)", "Porcentaje"]);
    expect(hojas.detalle[0][0]).toBe("Fecha");
    expect(hojas.detalle).toHaveLength(3);
    expect(nombreReporte(cierre)).toBe("Reporte_Financiero_Noviembre_2026.xlsx");
  });
});
