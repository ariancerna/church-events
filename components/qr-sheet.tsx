import QRCode from "qrcode";
import { notFound } from "next/navigation";

import { Page } from "@/components/page";
import { PrintButton } from "@/components/print-button";
import { EmptyState } from "@/components/ui";
import { CHURCH_NAME } from "@/lib/branding";
import { getGroupQrData } from "@/lib/data";
import { formatEventDate } from "@/lib/event-date";

/**
 * Hoja imprimible con el QR de cada integrante del grupo.
 * Se recorta y se le entrega uno a cada persona (o se pega en su credencial);
 * el líder los escanea el día del evento para marcar la llegada.
 */
export async function QrSheet({
  groupId,
  backHref,
}: {
  groupId: string;
  backHref: string;
}) {
  const group = await getGroupQrData(groupId);
  if (!group) notFound();

  const codes = await Promise.all(
    group.members.map(async (member) => ({
      id: member.id,
      name: member.name,
      checkedIn: member.checkedIn,
      dataUrl: await QRCode.toDataURL(member.qrToken, {
        margin: 1,
        width: 320,
        errorCorrectionLevel: "M",
        color: { dark: "#000000", light: "#ffffff" },
      }),
    })),
  );

  return (
    <Page
      back={{ href: backHref, label: "Volver al grupo" }}
      title="Códigos QR"
      meta={`${group.name} · ${group.event.name} · ${formatEventDate(group.event.date)}`}
      actions={codes.length > 0 ? <PrintButton /> : null}
    >
      {codes.length > 0 ? (
        <p className="mb-6 max-w-2xl text-muted xl:max-w-none print:hidden">
          Imprime esta hoja, recorta cada recuadro y entrégale el suyo a cada
          integrante. El día del evento, escanéalos desde la pestaña Llegada del grupo.
        </p>
      ) : null}

      {codes.length === 0 ? (
        <EmptyState
          title="Todavía no hay códigos"
          description="Aparecerá uno por cada integrante que inscribas en el grupo."
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 print:grid-cols-3 print:gap-2">
          {codes.map((code) => (
            <div
              key={code.id}
              className="flex break-inside-avoid flex-col items-center gap-2 rounded-2xl border border-line bg-white p-3 text-center print:border-black/30"
            >
              {/* Fondo blanco fijo: un QR sobre fondo oscuro no se escanea. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={code.dataUrl}
                alt={`Código QR de ${code.name}`}
                className="h-auto w-full max-w-[160px]"
              />
              <p className="w-full truncate text-sm font-bold text-black">
                {code.name}
              </p>
              <p className="text-[10px] leading-tight text-black/60">
                {group.event.name} · {CHURCH_NAME}
              </p>
            </div>
          ))}
        </div>
      )}
    </Page>
  );
}
