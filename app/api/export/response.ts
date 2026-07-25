import "server-only";
import { NextResponse } from "next/server";
import type ExcelJS from "exceljs";

/** Convierte el libro de Excel en una descarga con el nombre correcto. */
export async function excelResponse(workbook: ExcelJS.Workbook, filename: string) {
  const buffer = await workbook.xlsx.writeBuffer();

  // El nombre lleva tildes y espacios: se manda también en `filename*` con
  // codificación UTF-8 para que no se rompa en ningún navegador.
  const asciiName = filename.replace(/[^\x20-\x7E]/g, "_");

  return new NextResponse(new Uint8Array(buffer as ArrayBuffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(
        filename,
      )}`,
      "Cache-Control": "no-store",
    },
  });
}
