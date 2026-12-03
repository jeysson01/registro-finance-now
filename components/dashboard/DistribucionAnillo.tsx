"use client";

import { useEffect, useRef, useState } from "react";
import { Cell, Pie, PieChart, Tooltip } from "recharts";
import { Card } from "@/components/ui/card";
import { distribucionDelIngreso } from "@/lib/calc";
import {
  CATEGORIA_COLOR,
  COLOR_INGRESO_ADICIONAL,
  COLOR_SALDO_DISPONIBLE,
  INGRESO_ADICIONAL_ANILLO,
  SALDO_DISPONIBLE,
  type Categoria,
} from "@/lib/types";
import { formatSoles } from "@/lib/utils";

const RAD = Math.PI / 180;
const COLOR_AHORRO_OBJETIVO = "#A3E635";
const COLOR_AHORRO_BORDE = "#65A30D";

type CalloutItem = {
  key: string;
  label: string;
  shortLabel: string;
  pct: number;
  amount: number;
  color: string;
  ringBorderColor: string;
  anchorAngle: number;
  arcMidAngle: number;
  arcSpan: number;
  innerTextColor: string;
  showInnerPct: boolean;
};

type PositionedCallout = CalloutItem & {
  edgeX: number;
  edgeY: number;
  elbowX: number;
  dotX: number;
  labelY: number;
  isRight: boolean;
};

const SHORT_LABELS: Record<string, string> = {
  "Gastos fijos": "Gastos fijos",
  "Variables necesarios": "Variables nec.",
  Ocasionales: "Ocasionales",
  "Discrecionales (Ocio)": "Discrecionales",
  "Ingreso adicional": "Ingreso adic.",
  "Saldo disponible": "Saldo disp.",
  "Ahorro objetivo": "Ahorro obj.",
};

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  return {
    x: cx + radius * Math.cos(-angleDeg * RAD),
    y: cy + radius * Math.sin(-angleDeg * RAD),
  };
}

function describeDonutArc(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number
) {
  const span = Math.abs(startAngle - endAngle);
  if (span <= 0.01) return "";
  const clampedEnd = span >= 359.9 ? startAngle - 359.9 : endAngle;
  const p1 = polarToCartesian(cx, cy, outerR, startAngle);
  const p2 = polarToCartesian(cx, cy, outerR, clampedEnd);
  const p3 = polarToCartesian(cx, cy, innerR, clampedEnd);
  const p4 = polarToCartesian(cx, cy, innerR, startAngle);
  const largeArc = Math.abs(startAngle - clampedEnd) > 180 ? 1 : 0;
  return [
    `M ${p1.x} ${p1.y}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
    `L ${p3.x} ${p3.y}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x} ${p4.y}`,
    "Z",
  ].join(" ");
}

function relaxYPositions(items: { naturalY: number }[], minGap: number, minY: number, maxY: number) {
  const ys = items.map((item) => Math.max(minY, Math.min(maxY, item.naturalY)));
  for (let i = 1; i < ys.length; i++) {
    if (ys[i] - ys[i - 1] < minGap) {
      ys[i] = ys[i - 1] + minGap;
    }
  }
  if (ys.length > 0 && ys[ys.length - 1] > maxY) {
    ys[ys.length - 1] = maxY;
    for (let i = ys.length - 2; i >= 0; i--) {
      if (ys[i + 1] - ys[i] < minGap) {
        ys[i] = ys[i + 1] - minGap;
      }
    }
  }
  return ys.map((y) => Math.max(minY, Math.min(maxY, y)));
}

export function DistribucionAnillo({
  ingreso,
  ingresosAdicionales,
  gastosFijos,
  ahorroObjetivo = 0,
  porCategoria,
}: {
  ingreso: number;
  ingresosAdicionales: number;
  gastosFijos: number;
  ahorroObjetivo?: number;
  porCategoria: Record<Categoria, number>;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [chartWidth, setChartWidth] = useState(640);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      if (el.clientWidth > 0) setChartWidth(el.clientWidth);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const dist = distribucionDelIngreso({ ingreso, gastosFijos, ingresosAdicionales, porCategoria });
  const segmentos = [
    ...dist.segmentos.map((item) => ({
      name: item.nombre,
      value: item.monto,
      color: item.nombre === INGRESO_ADICIONAL_ANILLO ? COLOR_INGRESO_ADICIONAL : CATEGORIA_COLOR[item.nombre],
    })),
    { name: SALDO_DISPONIBLE, value: dist.saldo, color: COLOR_SALDO_DISPONIBLE },
  ];

  const gastado = dist.segmentos.reduce((sum, item) => sum + item.monto, 0);
  const vacio = ingreso <= 0 && gastado <= 0;
  const data = vacio
    ? [{ name: SALDO_DISPONIBLE, value: 1, color: COLOR_SALDO_DISPONIBLE }]
    : segmentos.filter((item) => item.value > 0);
  const base = ingreso > 0 ? ingreso : gastado;
  const totalPie = data.reduce((sum, item) => sum + item.value, 0);

  const isMobile = chartWidth < 520;
  const chartHeight = isMobile ? 310 : 350;
  const cx = chartWidth / 2;
  const cy = chartHeight / 2;
  const innerRadius = isMobile ? 38 : 60;
  const outerRadius = isMobile ? 58 : 94;
  const midRadius = (innerRadius + outerRadius) / 2;

  const ahorroVisible = vacio ? 0 : Math.min(Math.max(0, Number(ahorroObjetivo) || 0), dist.saldo);
  const saldoDisponiblePct = vacio ? 100 : base > 0 ? Math.round((dist.saldo / base) * 100) : 0;
  const ahorroObjetivoPct = vacio ? 0 : base > 0 ? Math.round((ahorroObjetivo / base) * 100) : 0;

  let cursorAngle = 90;
  let saldoEndAngle = -270;
  const callouts: CalloutItem[] = [];

  for (const slice of data) {
    const span = totalPie > 0 ? (slice.value / totalPie) * 360 : 0;
    const startAngle = cursorAngle;
    const endAngle = cursorAngle - span;
    cursorAngle = endAngle;

    const pct = vacio ? (slice.name === SALDO_DISPONIBLE ? 100 : 0) : base > 0 ? Math.round((slice.value / base) * 100) : 0;

    if (slice.name === SALDO_DISPONIBLE) {
      saldoEndAngle = endAngle;

      if (ahorroVisible > 0 && dist.saldo > 0) {
        const ahorroSpan = (ahorroVisible / totalPie) * 360;
        const ahorroStart = endAngle + ahorroSpan;
        const ahorroEnd = endAngle;
        const saldoLibreSpan = Math.max(0, span - ahorroSpan);

        const saldoAnchorAngle =
          saldoLibreSpan > 8
            ? startAngle - saldoLibreSpan / 2
            : startAngle - span * 0.25;
        const ahorroAnchorAngle =
          saldoLibreSpan > 8
            ? ahorroStart - ahorroSpan / 2
            : startAngle - span * 0.75;

        callouts.push({
          key: SALDO_DISPONIBLE,
          label: SALDO_DISPONIBLE,
          shortLabel: SHORT_LABELS[SALDO_DISPONIBLE] ?? SALDO_DISPONIBLE,
          pct: saldoDisponiblePct,
          amount: dist.saldo,
          color: COLOR_SALDO_DISPONIBLE,
          ringBorderColor: COLOR_SALDO_DISPONIBLE,
          anchorAngle: saldoAnchorAngle,
          arcMidAngle: saldoLibreSpan > 0 ? startAngle - saldoLibreSpan / 2 : saldoAnchorAngle,
          arcSpan: saldoLibreSpan,
          innerTextColor: "#FFFFFF",
          showInnerPct: saldoLibreSpan >= 18,
        });

        callouts.push({
          key: "Ahorro objetivo",
          label: "Ahorro objetivo",
          shortLabel: SHORT_LABELS["Ahorro objetivo"] ?? "Ahorro obj.",
          pct: ahorroObjetivoPct,
          amount: ahorroObjetivo,
          color: COLOR_AHORRO_OBJETIVO,
          ringBorderColor: COLOR_AHORRO_BORDE,
          anchorAngle: ahorroAnchorAngle,
          arcMidAngle: ahorroStart - ahorroSpan / 2,
          arcSpan: ahorroSpan,
          innerTextColor: "#14532D",
          showInnerPct: ahorroSpan >= 16,
        });
      } else {
        const midAngle = (startAngle + endAngle) / 2;
        callouts.push({
          key: SALDO_DISPONIBLE,
          label: SALDO_DISPONIBLE,
          shortLabel: SHORT_LABELS[SALDO_DISPONIBLE] ?? SALDO_DISPONIBLE,
          pct,
          amount: vacio ? 0 : slice.value,
          color: slice.color,
          ringBorderColor: slice.color,
          anchorAngle: midAngle,
          arcMidAngle: midAngle,
          arcSpan: span,
          innerTextColor: "#FFFFFF",
          showInnerPct: span >= 16,
        });
      }
      continue;
    }

    const midAngle = (startAngle + endAngle) / 2;
    callouts.push({
      key: slice.name,
      label: slice.name,
      shortLabel: SHORT_LABELS[slice.name] ?? slice.name,
      pct,
      amount: slice.value,
      color: slice.color,
      ringBorderColor: slice.name === INGRESO_ADICIONAL_ANILLO ? "#CA8A04" : slice.color,
      anchorAngle: midAngle,
      arcMidAngle: midAngle,
      arcSpan: span,
      innerTextColor: slice.name === INGRESO_ADICIONAL_ANILLO ? "#111827" : "#FFFFFF",
      showInnerPct: span >= 16,
    });
  }

  const ahorroOverlaySpan = totalPie > 0 && ahorroVisible > 0 ? (ahorroVisible / totalPie) * 360 : 0;
  const ahorroOverlayStart = saldoEndAngle + ahorroOverlaySpan;
  const ahorroOverlayEnd = saldoEndAngle;
  const ahorroOverlayPath =
    ahorroOverlaySpan > 0
      ? describeDonutArc(cx, cy, innerRadius, outerRadius, ahorroOverlayStart, ahorroOverlayEnd)
      : "";

  const rawPoints = callouts.map((item) => {
    const edge = polarToCartesian(cx, cy, outerRadius, item.anchorAngle);
    const isRight = Math.cos(-item.anchorAngle * RAD) >= 0;
    return { item, edge, isRight };
  });

  const rightItems = rawPoints.filter((p) => p.isRight).sort((a, b) => a.edge.y - b.edge.y);
  const leftItems = rawPoints.filter((p) => !p.isRight).sort((a, b) => a.edge.y - b.edge.y);

  const minGap = isMobile ? 22 : 26;
  const rightYs = relaxYPositions(
    rightItems.map((p) => ({ naturalY: p.edge.y })),
    minGap,
    22,
    chartHeight - 22
  );
  const leftYs = relaxYPositions(
    leftItems.map((p) => ({ naturalY: p.edge.y })),
    minGap,
    22,
    chartHeight - 22
  );

  const positioned: PositionedCallout[] = [
    ...rightItems.map((p, idx) => {
      const labelY = rightYs[idx];
      const elbowX = p.edge.x + (isMobile ? 8 : 14);
      const dotX = Math.max(elbowX + (isMobile ? 8 : 20), cx + outerRadius + (isMobile ? 16 : 34));
      return { ...p.item, edgeX: p.edge.x, edgeY: p.edge.y, elbowX, dotX, labelY, isRight: true };
    }),
    ...leftItems.map((p, idx) => {
      const labelY = leftYs[idx];
      const elbowX = p.edge.x - (isMobile ? 8 : 14);
      const dotX = Math.min(elbowX - (isMobile ? 8 : 20), cx - outerRadius - (isMobile ? 16 : 34));
      return { ...p.item, edgeX: p.edge.x, edgeY: p.edge.y, elbowX, dotX, labelY, isRight: false };
    }),
  ];

  const legendItems = [
    ...segmentos.map((item) => ({
      name: item.name,
      value: item.value,
      color: item.color,
      pct: vacio ? (item.name === SALDO_DISPONIBLE ? 100 : 0) : base > 0 ? (item.value / base) * 100 : 0,
      isOverlay: false,
    })),
    {
      name: "Ahorro objetivo (sobre saldo)",
      value: ahorroObjetivo,
      color: COLOR_AHORRO_OBJETIVO,
      pct: vacio ? 0 : base > 0 ? (ahorroObjetivo / base) * 100 : 0,
      isOverlay: true,
    },
  ];

  return (
    <Card accent="success">
      <h3 className="text-base font-semibold">Distribución del ingreso</h3>
      <p className="mt-1 text-sm text-muted">
        Los ingresos del mes son el 100 % del anillo. El tramo amarillo claro es el ingreso adicional, el verde es el saldo disponible y el sombreado verde lima muestra tu ahorro objetivo sobrepuesto al saldo.
      </p>

      <div ref={wrapRef} className="relative mt-4 w-full" style={{ height: chartHeight }}>
        <PieChart width={chartWidth} height={chartHeight}>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx={cx}
            cy={cy}
            startAngle={90}
            endAngle={-270}
            innerRadius={innerRadius}
            outerRadius={outerRadius}
            stroke="#fff"
            strokeWidth={2}
            isAnimationActive={false}
          >
            {data.map((item) => (
              <Cell key={item.name} fill={item.color} />
            ))}
          </Pie>
          {ahorroOverlaySpan > 0 && (
            <Pie
              data={[{ name: "Ahorro objetivo", value: ahorroVisible }]}
              dataKey="value"
              nameKey="name"
              cx={cx}
              cy={cy}
              startAngle={ahorroOverlayStart}
              endAngle={ahorroOverlayEnd}
              innerRadius={innerRadius}
              outerRadius={outerRadius}
              fill="#A3E635"
              fillOpacity={0.68}
              stroke={COLOR_AHORRO_BORDE}
              strokeWidth={1.5}
              isAnimationActive={false}
            />
          )}
          <Tooltip
            formatter={(value, name) => [
              formatSoles(vacio && name === SALDO_DISPONIBLE ? 0 : Number(value)),
              name,
            ]}
          />
        </PieChart>

        <svg
          width={chartWidth}
          height={chartHeight}
          className="pointer-events-none absolute inset-0 overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <pattern id="ahorro-lima-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="8" height="8" fill="#A3E635" fillOpacity="0.35" />
              <line x1="0" y1="0" x2="0" y2="8" stroke="#65A30D" strokeWidth="2" strokeOpacity="0.55" />
            </pattern>
          </defs>
          {ahorroOverlayPath && (
            <path d={ahorroOverlayPath} fill="url(#ahorro-lima-hatch)" stroke={COLOR_AHORRO_BORDE} strokeWidth={1.5} />
          )}
          {callouts.map((item) => {
            if (!item.showInnerPct) return null;
            const pos = polarToCartesian(cx, cy, midRadius, item.arcMidAngle);
            return (
              <text
                key={`inner-${item.key}`}
                x={pos.x}
                y={pos.y}
                textAnchor="middle"
                dominantBaseline="central"
                fill={item.innerTextColor}
                fontSize={isMobile ? 10 : 12}
                fontWeight={700}
              >
                {item.pct}%
              </text>
            );
          })}

          {positioned.map((item) => {
            const label = isMobile ? item.shortLabel : item.label;
            const dir = item.isRight ? 1 : -1;
            const points = `${item.edgeX},${item.edgeY} ${item.elbowX},${item.labelY} ${item.dotX},${item.labelY}`;
            return (
              <g key={`callout-${item.key}`}>
                <polyline points={points} fill="none" stroke="#CBD5E1" strokeWidth={1.25} />
                <circle
                  cx={item.edgeX}
                  cy={item.edgeY}
                  r={isMobile ? 3.2 : 4}
                  fill="#FFFFFF"
                  stroke={item.ringBorderColor}
                  strokeWidth={2}
                />
                <circle cx={item.dotX} cy={item.labelY} r={2.5} fill="#CBD5E1" />
                <text
                  x={item.dotX + dir * 7}
                  y={item.labelY}
                  dominantBaseline="central"
                  textAnchor={item.isRight ? "start" : "end"}
                  fill="#111827"
                  fontSize={isMobile ? 10.5 : 12}
                  fontWeight={500}
                >
                  {label} · {item.pct}%
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1.5 border-t border-border/70 pt-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
        {legendItems.map((item) => (
          <div key={item.name} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2">
              {item.isOverlay ? (
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-sm border"
                  style={{
                    background: "repeating-linear-gradient(45deg, #A3E635, #A3E635 2px, #84CC16 2px, #84CC16 4px)",
                    borderColor: COLOR_AHORRO_BORDE,
                  }}
                />
              ) : (
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
              )}
              <span className="truncate text-muted">{item.name}</span>
            </span>
            <span className="shrink-0 font-medium tabular-nums">
              {formatSoles(item.value)} · {item.pct.toFixed(0)}%
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}
