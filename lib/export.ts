import "server-only";
import ExcelJS from "exceljs";

import { prisma } from "@/lib/prisma";
import { PAYMENT_LABEL, TIME_ZONE } from "@/lib/format";

/**
 * Genera el Excel de un evento completo o de un solo grupo.
 * Quién puede pedir cada uno se decide en las rutas de `app/api/export`.
 */

type Scope = { kind: "event"; eventId: string } | { kind: "group"; groupId: string };

const HEADER_FILL = "FF2A6199"; // el azul de la app

export async function buildMembersWorkbook(scope: Scope) {
  const groups = await prisma.group.findMany({
    where:
      scope.kind === "event" ? { eventId: scope.eventId } : { id: scope.groupId },
    orderBy: { createdAt: "asc" },
    include: {
      event: true,
      leader: { select: { name: true } },
      members: { orderBy: { name: "asc" } },
    },
  });

  if (groups.length === 0) {
    return { workbook: emptyWorkbook(), filename: "sin-datos.xlsx" };
  }

  const event = groups[0].event;
  const fee = event.feeAmount != null ? Number(event.feeAmount) : null;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "App de inscripciones";
  workbook.created = new Date();

  // --- Hoja 1: integrantes ---------------------------------------------------
  const sheet = workbook.addWorksheet("Integrantes");
  sheet.columns = [
    { header: "Grupo", key: "grupo", width: 24 },
    { header: "Líder", key: "lider", width: 22 },
    { header: "Misión del grupo", key: "mision", width: 30 },
    { header: "Nombre", key: "nombre", width: 28 },
    { header: "Teléfono", key: "telefono", width: 16 },
    { header: "Contacto de emergencia", key: "emergencia", width: 26 },
    { header: "Tel. emergencia", key: "telEmergencia", width: 16 },
    { header: "Estado de pago", key: "estado", width: 15 },
    { header: "Monto pagado", key: "pagado", width: 14 },
    { header: "Falta", key: "falta", width: 12 },
    { header: "¿Llegó?", key: "llego", width: 10 },
    { header: "Hora de llegada", key: "horaLlegada", width: 20 },
    { header: "Notas", key: "notas", width: 34 },
  ];

  let totalPaid = 0;
  let totalMembers = 0;

  for (const group of groups) {
    for (const m of group.members) {
      const paid = Number(m.amountPaid);
      totalPaid += paid;
      totalMembers++;

      sheet.addRow({
        grupo: group.name,
        lider: group.leader?.name ?? "sin asignar",
        mision: group.mission ?? "",
        nombre: m.name,
        telefono: m.phone ?? "",
        emergencia: m.emergencyContactName ?? "",
        telEmergencia: m.emergencyContactPhone ?? "",
        estado: PAYMENT_LABEL[m.paymentStatus],
        pagado: paid,
        falta: fee != null ? Math.max(fee - paid, 0) : "",
        llego: m.checkedIn ? "Sí" : "No",
        horaLlegada: m.checkedInAt ? formatDateTime(m.checkedInAt) : "",
        notas: m.notes ?? "",
      });
    }
  }

  styleHeader(sheet);
  moneyColumns(sheet, ["pagado", "falta"]);

  if (totalMembers > 0) {
    const totals = sheet.addRow({
      grupo: "TOTAL",
      nombre: `${totalMembers} integrantes`,
      pagado: totalPaid,
      falta: fee != null ? Math.max(fee * totalMembers - totalPaid, 0) : "",
    });
    totals.font = { bold: true };
  }

  sheet.autoFilter = { from: "A1", to: { row: 1, column: sheet.columnCount } };
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  // --- Hoja 2: resumen por grupo (solo cuando se exporta el evento) ---------
  if (scope.kind === "event") {
    const summary = workbook.addWorksheet("Resumen por grupo");
    summary.columns = [
      { header: "Grupo", key: "grupo", width: 24 },
      { header: "Líder", key: "lider", width: 22 },
      { header: "Integrantes", key: "integrantes", width: 12 },
      { header: "Pagó todo", key: "pago", width: 11 },
      { header: "Parcial", key: "parcial", width: 10 },
      { header: "Sin pagar", key: "sinPagar", width: 11 },
      { header: "Recaudado", key: "recaudado", width: 14 },
      { header: "Esperado", key: "esperado", width: 14 },
      { header: "Llegaron", key: "llegaron", width: 11 },
    ];

    for (const group of groups) {
      const members = group.members;
      const collected = members.reduce((a, m) => a + Number(m.amountPaid), 0);
      summary.addRow({
        grupo: group.name,
        lider: group.leader?.name ?? "sin asignar",
        integrantes: members.length,
        pago: members.filter((m) => m.paymentStatus === "PAID").length,
        parcial: members.filter((m) => m.paymentStatus === "PARTIAL").length,
        sinPagar: members.filter((m) => m.paymentStatus === "UNPAID").length,
        recaudado: collected,
        esperado: fee != null ? fee * members.length : "",
        llegaron: `${members.filter((m) => m.checkedIn).length}/${members.length}`,
      });
    }

    styleHeader(summary);
    moneyColumns(summary, ["recaudado", "esperado"]);
  }

  const base =
    scope.kind === "event"
      ? `${event.name} - integrantes`
      : `${event.name} - ${groups[0].name}`;

  return { workbook, filename: `${safeFilename(base)}.xlsx` };
}

// --- Utilidades -------------------------------------------------------------

function emptyWorkbook() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Integrantes");
  ws.addRow(["Todavía no hay integrantes que exportar."]);
  return wb;
}

function styleHeader(sheet: ExcelJS.Worksheet) {
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: HEADER_FILL },
  };
  header.alignment = { vertical: "middle" };
  header.height = 22;
}

function moneyColumns(sheet: ExcelJS.Worksheet, keys: string[]) {
  for (const key of keys) {
    const column = sheet.getColumn(key);
    // Formato de soles, para que en Excel se pueda sumar como número.
    column.numFmt = '"S/" #,##0.00';
  }
}

function formatDateTime(date: Date): string {
  return new Intl.DateTimeFormat("es-PE", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: TIME_ZONE,
  }).format(date);
}

/** Quita del nombre del archivo los caracteres que Windows no acepta. */
function safeFilename(value: string): string {
  return value
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}
