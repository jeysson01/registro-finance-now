"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { descargarCierreExcel } from "@/lib/excel";
import { etiquetaPeriodo } from "@/lib/periodo";
import type { CierreMensual } from "@/lib/types";
import { formatSoles } from "@/lib/utils";

export function HistorialCierres({ actual, cierres }: { actual: CierreMensual; cierres: CierreMensual[] }) {
  const [activo, setActivo] = useState<string | null>(cierres[0]?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const seleccionado = cierres.find((cierre) => cierre.id === activo) ?? null;

  async function descargar(cierre: CierreMensual) {
    setError(null);
    try {
      await descargarCierreExcel(cierre);
    } catch {
      setError("No se pudo generar el Excel.");
    }
  }

  return (
    <div className="space-y-4">
      <Card accent="warning">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">Resumen de {etiquetaPeriodo(actual)}</h3>
            <p className="mt-1 text-sm text-muted">Descarga el Excel cuando quieras. Siempre usa los ingresos, gastos y movimientos registrados hasta este momento.</p>
          </div>
          <Button onClick={() => void descargar(actual)}>
            <Download className="h-4 w-4" /> Descargar Excel
          </Button>
        </div>
        <dl className="mt-4 grid gap-3 sm:grid-cols-3">
          <Dato label="Ingreso base" valor={formatSoles(actual.ingreso_base)} />
          <Dato label="Ingresos adicionales" valor={formatSoles(actual.ingresos_adicionales)} />
          <Dato label="Total gastado" valor={formatSoles(actual.total_gastado)} />
          <Dato label="Ahorro real" valor={formatSoles(actual.ahorro_real)} />
        </dl>
        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
      </Card>
      <Card>
        <h3 className="text-base font-semibold">Historial de cierres</h3>
        <p className="mt-1 text-sm text-muted">Los meses ya cerrados conservan la foto de ese cierre y también se descargan en Excel.</p>
        {cierres.length === 0 && <p className="mt-4 text-sm text-muted">Todavía no hay meses cerrados.</p>}
        <ul className="mt-4 space-y-2">
          {cierres.map((cierre) => (
            <li key={cierre.id}>
              <button
                type="button"
                onClick={() => setActivo(cierre.id)}
                className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left text-sm ${
                  cierre.id === activo ? "bg-black text-white" : "bg-background"
                }`}
              >
                <span className="font-medium">{etiquetaPeriodo(cierre)}</span>
                <span className="tabular-nums">Ahorro {formatSoles(cierre.ahorro_real)}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
      {seleccionado && (
        <Card accent="success">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold">{etiquetaPeriodo(seleccionado)}</h3>
              <p className="mt-1 text-sm text-muted">Instantánea guardada al cerrar el mes.</p>
            </div>
            <Button variant="outline" onClick={() => void descargar(seleccionado)}>
              <Download className="h-4 w-4" /> Descargar Excel
            </Button>
          </div>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            <Dato label="Ingreso base" valor={formatSoles(seleccionado.ingreso_base)} />
            <Dato label="Ingresos adicionales" valor={formatSoles(seleccionado.ingresos_adicionales)} />
            <Dato label="Ajuste de cierre" valor={formatSoles(seleccionado.ajuste)} />
            <Dato label="Total de ingresos" valor={formatSoles(seleccionado.total_ingresos)} />
            <Dato label="Total gastado" valor={formatSoles(seleccionado.total_gastado)} />
            <Dato label="Ahorro real" valor={formatSoles(seleccionado.ahorro_real)} />
          </dl>
          {error && <p className="mt-3 text-sm text-danger">{error}</p>}
        </Card>
      )}
    </div>
  );
}

function Dato({ label, valor }: { label: string; valor: string }) {
  return (
    <div className="rounded-2xl bg-background px-4 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-base font-semibold tabular-nums">{valor}</dd>
    </div>
  );
}
