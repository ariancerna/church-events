import QRCode from "qrcode";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/ui";
import { PrintButton } from "@/components/print-button";
import { CHURCH_NAME } from "@/lib/branding";
import { getGroupQrData } from "@/lib/data";
import { formatDate } from "@/lib/format";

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
    <>
      <div className="print:hidden">
        <PageHeader
          title={`Códigos QR · ${group.name}`}
          subtitle={`${group.event.name} · ${formatDate(group.event.date)} · ${
            codes.length
          } integrante(s)`}
          backHref={backHref}
          backLabel="Volver al grupo"
          action={<PrintButton />}
        />

        {codes.length > 0 ? (
          <p className="mb-6 rounded-lg border border-line bg-surface-2 px-4 py-3 text-sm text-muted">
            Imprime esta hoja, recorta cada recuadro y entrégale el suyo a cada
            integrante. El día del evento, escanéalos desde la pantalla del grupo
            para marcar su llegada.
          </p>
        ) : null}
      </div>

      {codes.length === 0 ? (
        <p className="text-sm text-muted">
          Este grupo todavía no tiene integrantes.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 print:grid-cols-3 print:gap-2">
          {codes.map((code) => (
            <div
              key={code.id}
              className="flex break-inside-avoid flex-col items-center gap-2 rounded-lg border border-line bg-white p-3 text-center print:border-black/30"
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
    </>
  );
}
