"use client";

import { useEffect, useRef, useState } from "react";
import { Flame } from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatSoles } from "@/lib/utils";

function useAnimatedNumber(value: number) {
  const [display, setDisplay] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    const start = from.current;
    const t0 = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / 500);
      setDisplay(start + (value - start) * p);
      if (p < 1) frame = requestAnimationFrame(tick);
      else from.current = value;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return display;
}

export function DineroSeguro({
  gastadoHoy,
  restante,
  limiteFijo,
  superoLimite,
}: {
  gastadoHoy: number;
  restante: number;
  limiteFijo: number;
  superoLimite: boolean;
}) {
  const animado = useAnimatedNumber(restante);
  return (
    <Card accent="success" className="border-l-success">
      <div className="flex items-center gap-2">
        <Flame className="h-5 w-5 text-success" />
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Dinero seguro para quemar</h2>
      </div>
      <div className="mt-5 grid grid-cols-3 items-end gap-2">
        <div>
          <p className="text-xs text-muted sm:text-sm">Gastado hoy</p>
          <p
            className="mt-1 text-lg font-bold tabular-nums sm:text-2xl"
            style={{ color: superoLimite ? "#EF4444" : "#111827" }}
          >
            {formatSoles(gastadoHoy)}
          </p>
        </div>
        <div className="text-center ">
          <p className="text-xs text-muted sm:text-sm">Límite diario hoy</p>
          <p className="mt-1 text-lg font-bold tabular-nums sm:text-2xl">{formatSoles(limiteFijo)}</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted sm:text-sm">Dinero seguro restante</p>
          <p className="mt-1 text-2xl font-bold tabular-nums sm:text-4xl">{formatSoles(animado)}</p>
        </div>

      </div>
    </Card>
  );
}
