import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PublicShell } from "@/components/public-shell";
import { CHURCH_NAME } from "@/lib/branding";
import { getPublicEvent } from "@/lib/data";
import { formatDate } from "@/lib/format";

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
      subtitle={[event.eventType, formatDate(event.date)]
        .filter(Boolean)
        .join(" · ")}
    >
      {event.description ? (
        <div className="card mb-6 p-5">
          <p className="whitespace-pre-line">{event.description}</p>
        </div>
      ) : null}

      <section className="card p-5">
        <h2 className="mb-1 text-lg font-semibold">Qué llevar</h2>
        {event.packingList.length === 0 ? (
          <p className="text-sm text-muted">
            Todavía no se publicó la lista. Vuelve a entrar más adelante o
            pregúntale a tu líder.
          </p>
        ) : (
          <>
            <p className="mb-4 text-sm text-muted">
              Revisa que no falte nada antes de salir de casa.
            </p>
            <ul className="space-y-2">
              {event.packingList.map((item, index) => (
                <li key={`${item}-${index}`} className="flex items-start gap-3">
                  <span
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-accent/12 text-xs font-bold text-brand"
                    aria-hidden="true"
                  >
                    {index + 1}
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <p className="mt-6 text-center text-sm text-muted">
        ¿Dudas? Escríbele al líder de tu grupo.
      </p>
    </PublicShell>
  );
}
