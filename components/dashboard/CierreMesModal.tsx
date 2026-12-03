"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { etiquetaPeriodo, nombreMes, type Periodo } from "@/lib/periodo";
import { formatSoles } from "@/lib/utils";

function parseMonto(value: string) {
  const texto = value.trim().replace(",", ".");
  if (!texto || texto === "-" || texto === "." || texto === "-.") return 0;
  const numero = Number(texto);
  return Number.isFinite(numero) ? numero : null;
}

export function CierreMesModal({
  periodoCierre,
  periodoNuevo,
  ingresoBase,
  ingresosAdicionales,
  gastosFijos,
  gastadoVariable,
  onConfirmarCierre,
  onConfirmarNuevo,
}: {
  periodoCierre: Periodo;
  periodoNuevo: Periodo;
  ingresoBase: number;
  ingresosAdicionales: number;
  gastosFijos: number;
  gastadoVariable: number;
  onConfirmarCierre: (ajuste: number) => Promise<void>;
  onConfirmarNuevo: (ingresoBase: number) => Promise<void>;
}) {
  const [paso, setPaso] = useState<1 | 2>(1);
  const [ajuste, setAjuste] = useState("");
  const [ingresoNuevo, setIngresoNuevo] = useState(String(ingresoBase));
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const ajusteNum = parseMonto(ajuste) ?? 0;
  const totalIngresos = ingresoBase + ingresosAdicionales + ajusteNum;
  const totalGastado = gastosFijos + gastadoVariable;
  const ahorroReal = totalIngresos - totalGastado;
  const mesCerrado = etiquetaPeriodo(periodoCierre);
  const mesNuevo = etiquetaPeriodo(periodoNuevo);

  async function cerrar() {
    const numero = parseMonto(ajuste);
    if (ajuste.trim() && numero == null) {
      setError("El ajuste tiene que ser un número. Usa un valor negativo para un descuento.");
      return;
    }
    setError(null);
    setOcupado(true);
    try {
      await onConfirmarCierre(numero ?? 0);
      setPaso(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cerrar el mes.");
    } finally {
      setOcupado(false);
    }
  }

  async function empezar() {
    const numero = parseMonto(ingresoNuevo);
    if (numero == null || numero < 0) {
      setError("Escribe el ingreso neto base de este mes.");
      return;
    }
    setError(null);
    setOcupado(true);
    try {
      await onConfirmarNuevo(numero);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo abrir el mes nuevo.");
      setOcupado(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-4 sm:items-center">
      <div role="dialog" aria-modal="true" aria-labelledby="cierre-titulo" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">Paso {paso} de 2</p>
        <h2 id="cierre-titulo" className="mt-1 text-lg font-semibold">
          {paso === 1 ? `Cierre de ${mesCerrado}` : `Nuevo ciclo: ${mesNuevo}`}
        </h2>
        {paso === 1 ? (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-muted">
              {mesCerrado} sigue abierto. Guarda el historial y descarga el Excel antes de empezar {nombreMes(periodoNuevo.mes).toLowerCase()}.
            </p>
            <dl className="space-y-2 rounded-2xl bg-background px-4 py-3 text-sm">
              <Fila label="Ingreso base" valor={formatSoles(ingresoBase)} />
              <Fila label="Ingresos adicionales" valor={formatSoles(ingresosAdicionales)} />
              <Fila label="Total gastado" valor={formatSoles(totalGastado)} detalle={`Fijos ${formatSoles(gastosFijos)} + movimientos ${formatSoles(gastadoVariable)}`} />
              <Fila label="Ahorro real" valor={formatSoles(ahorroReal)} />
            </dl>
            <div>
              <Label>Ajuste final de cierre (opcional)</Label>
              <Input
                inputMode="decimal"
                placeholder="0.00"
                value={ajuste}
                onChange={(event) => setAjuste(event.target.value)}
              />
              <p className="mt-1 text-xs text-muted">Positivo si faltó un ingreso del último día. Negativo si hubo un descuento de AFP.</p>
            </div>
            {error && <p className="text-sm text-danger">{error}</p>}
            <Button className="w-full" disabled={ocupado} onClick={() => void cerrar()}>
              {ocupado ? "Guardando…" : "Cerrar mes y guardar historial"}
            </Button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-muted">¿Cuánto fue tu ingreso neto base para este nuevo mes?</p>
            <div>
              <Label>Ingreso neto base de {mesNuevo} (S/)</Label>
              <Input inputMode="decimal" value={ingresoNuevo} onChange={(event) => setIngresoNuevo(event.target.value)} />
              <p className="mt-1 text-xs text-muted">Viene con el ingreso base de {mesCerrado} para ajustarlo si cambió el sueldo o la AFP. Los gastos fijos y el ahorro objetivo se mantienen. Los gastos del mes empiezan en S/ 0.00.</p>
            </div>
            {error && <p className="text-sm text-danger">{error}</p>}
            <Button className="w-full" disabled={ocupado} onClick={() => void empezar()}>
              {ocupado ? "Abriendo…" : `Empezar ${nombreMes(periodoNuevo.mes).toLowerCase()}`}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function Fila({ label, valor, detalle }: { label: string; valor: string; detalle?: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt>
        <span className="font-medium">{label}</span>
        {detalle && <span className="mt-0.5 block text-xs text-muted">{detalle}</span>}
      </dt>
      <dd className="shrink-0 tabular-nums">{valor}</dd>
    </div>
  );
}
