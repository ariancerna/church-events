import { NextResponse } from "next/server";

import { buildMembersWorkbook } from "@/lib/export";
import { HttpError, requireGroupAccess } from "@/lib/guards";
import { excelResponse } from "../../response";

type Params = { params: Promise<{ id: string }> };

/**
 * Excel de un solo grupo. `requireGroupAccess` en modo lectura deja pasar al
 * admin, al pastor y al líder de ESE grupo — nunca al líder de otro.
 */
export async function GET(_request: Request, { params }: Params) {
  try {
    const { id } = await params;
    await requireGroupAccess(id, "read");

    const { workbook, filename } = await buildMembersWorkbook({
      kind: "group",
      groupId: id,
    });
    return excelResponse(workbook, filename);
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[export grupo]", error);
    return NextResponse.json(
      { error: "No se pudo generar el Excel." },
      { status: 500 },
    );
  }
}
