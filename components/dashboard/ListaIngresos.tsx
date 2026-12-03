"use client";

import { useMemo, useState } from "react";
import { Pencil, Search, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { esDelMes } from "@/lib/calc";
import { COLOR_INGRESO_ADICIONAL, type IngresoAdicional } from "@/lib/types";
import { formatSoles } from "@/lib/utils";

const PAGE = 8;

export function ListaIngresos({
  items,
  fechaMes,
  onEdit,
  onDelete,
}: {
  items: IngresoAdicional[];
  fechaMes?: Date;
  onEdit: (item: IngresoAdicional) => void;
  onDelete: (item: IngresoAdicional) => void;
}) {
  const [q, setQ] = useState("");
  const [periodo, setPeriodo] = useState<"todos" | "mes">("todos");
  const [page, setPage] = useState(0);

  const filtrados = useMemo(() => {
    return items.filter((item) => {
      if (periodo === "mes" && fechaMes && !esDelMes(item.fecha, fechaMes)) return false;
      if (q) {
        const texto = `${item.detalle || ""} ${item.origen || ""}`.toLowerCase();
        if (!texto.includes(q.toLowerCase())) return false;
      }
      return true;
    });
  }, [items, periodo, fechaMes, q]);

  const pages = Math.max(1, Math.ceil(filtrados.length / PAGE));
  const safePage = Math.min(page, pages - 1);
  const slice = filtrados.slice(safePage * PAGE, safePage * PAGE + PAGE);

  return (
    <Card accent="success">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold">Ingresos adicionales</h3>
          <p className="mt-1 text-sm text-muted">Bonos, ventas y abonos adicionales. Los del mes actual se suman al ingreso antes de calcular el ahorro.</p>
        </div>
        {fechaMes && (
          <Select
            value={periodo}
            className="w-40"
            onChange={(e) => {
              setPeriodo(e.target.value as "todos" | "mes");
              setPage(0);
            }}
          >
            <option value="todos">Todos los meses</option>
            <option value="mes">Solo este mes</option>
          </Select>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input
            placeholder="Buscar en detalle u origen…"
            value={q}
            className="pl-9"
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
          />
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted">
              {["Fecha", "Hora", "Categoría", "Detalle", "Origen", "Monto", ""].map((h) => (
                <th key={h} className="pb-2 pr-3 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slice.length === 0 && (
              <tr>
                <td colSpan={7} className="py-6 text-center text-muted">
                  No hay ingresos adicionales registrados.
                </td>
              </tr>
            )}
            {slice.map((item) => (
              <tr key={item.id} className="border-b border-border/70">
                <td className="py-2.5 pr-3 text-muted">{item.fecha ?? "—"}</td>
                <td className="py-2.5 pr-3 text-muted">{item.hora ? item.hora.slice(0, 8) : "—"}</td>
                <td className="py-2.5 pr-3">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: COLOR_INGRESO_ADICIONAL }} />
                    Ingreso adicional
                  </span>
                </td>
                <td className="py-2.5 pr-3">{item.detalle || "Ingreso"}</td>
                <td className="py-2.5 pr-3">
                  <Badge variant="success">{item.origen || "Sin origen"}</Badge>
                </td>
                <td className="py-2.5 pr-3 text-right font-semibold text-success-dark">{formatSoles(Number(item.monto))}</td>
                <td className="py-2.5">
                  <div className="flex justify-end gap-1">
                    <button type="button" aria-label="Editar ingreso" className="rounded-lg p-1.5 hover:bg-background" onClick={() => onEdit(item)}>
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button type="button" aria-label="Eliminar ingreso" className="rounded-lg p-1.5 text-danger hover:bg-danger-light" onClick={() => onDelete(item)}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex items-center justify-between text-sm text-muted">
        <span>
          {filtrados.length} ingreso{filtrados.length === 1 ? "" : "s"} adicional{filtrados.length === 1 ? "" : "es"}
        </span>
        <div className="flex gap-2">
          <button type="button" className="rounded-lg border border-border px-3 py-1 disabled:opacity-40" disabled={safePage === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
            Anterior
          </button>
          <span className="py-1">
            {safePage + 1} / {pages}
          </span>
          <button type="button" className="rounded-lg border border-border px-3 py-1 disabled:opacity-40" disabled={safePage + 1 >= pages} onClick={() => setPage((p) => p + 1)}>
            Siguiente
          </button>
        </div>
      </div>
    </Card>
  );
}
