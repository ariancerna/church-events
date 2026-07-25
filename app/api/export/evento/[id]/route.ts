import { NextResponse } from "next/server";

import { buildMembersWorkbook } from "@/lib/export";
import { HttpError, requireGlobalViewer } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { excelResponse } from "../../response";

type Params = { params: Promise<{ id: string }> };

/** Excel del evento completo. Solo admin y pastor (exportar no modifica nada). */
export async function GET(_request: Request, { params }: Params) {
  try {
    await requireGlobalViewer();
    const { id } = await params;

    const event = await prisma.event.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!event) throw new HttpError(404, "El evento no existe.");

    const { workbook, filename } = await buildMembersWorkbook({
      kind: "event",
      eventId: id,
    });
    return excelResponse(workbook, filename);
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[export evento]", error);
    return NextResponse.json(
      { error: "No se pudo generar el Excel." },
      { status: 500 },
    );
  }
}
