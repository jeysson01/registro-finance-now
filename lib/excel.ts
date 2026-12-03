import { hojasDelCierre, nombreReporte } from "@/lib/reporte-cierre";
import type { CierreMensual } from "@/lib/types";

export async function descargarCierreExcel(cierre: CierreMensual) {
  const XLSX = await import("xlsx");
  const hojas = hojasDelCierre(cierre);
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(hojas.resumen), "Resumen y Ahorro");
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(hojas.distribucion), "Distribución por Categoría");
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(hojas.detalle), "Detalle de Movimientos");
  XLSX.writeFile(libro, nombreReporte(cierre));
}
