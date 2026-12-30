import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PackingChecklist } from "@/components/packing-checklist";
import { PublicShell } from "@/components/public-shell";
import { CHURCH_NAME } from "@/lib/branding";
import { getPublicEvent } from "@/lib/data";
import { countdown, formatEventDate } from "@/lib/event-date";

type Props = { params: Promise<{ publicCode: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { publicCode } = await params;
  const event = await getPublicEvent(publicCode);
  return {
    title: event ? `${event.name} · ${CHURCH_NAME}` : "Evento no encontrado",
    robots: { index: false, follow: false },
  };
}

/**
 * Página PÚBLICA de información del evento (se comparte por WhatsApp).
 * Muestra nombre, fecha, descripción y la lista de qué llevar.
 * No expone integrantes, pagos ni ningún otro dato.
 */
export default async function PublicEventPage({ params }: Props) {
  const { publicCode } = await params;
  const event = await getPublicEvent(publicCode);
  if (!event) notFound();

  return (
    <PublicShell
      title={event.name}
      badge={countdown(event.date)}
      subtitle={[event.eventType, event.date ? formatEventDate(event.date) : null]
        .filter(Boolean)
        .join(" · ")}
    >
      {event.description ? (
        <p className="mb-10 whitespace-pre-line break-words text-lg leading-relaxed">
          {event.description}
        </p>
      ) : null}

      <section>
        <h2 className="mb-4 text-3xl font-extrabold">Qué llevar</h2>
        {event.packingList.length === 0 ? (
          <p className="text-muted">
            Todavía no se publicó la lista. Vuelve a entrar más adelante o
            pregúntale a tu líder.
          </p>
        ) : (
          <PackingChecklist publicCode={publicCode} items={event.packingList} />
        )}
      </section>

      <p className="mt-10 text-muted">¿Dudas? Escríbele al líder de tu grupo.</p>
    </PublicShell>
  );
}
