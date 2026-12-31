import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { ThemeButton } from "@/components/theme-toggle";

/**
 * Una pantalla: arriba el título, las cifras y los botones; debajo, el contenido.
 * Todas las pantallas con sesión se arman con esto.
 *
 * En el celular la cabecera va en columna. En la computadora es una franja baja:
 * el título y las cifras a la izquierda, y los botones arriba a la derecha.
 */
export function Page({
  title,
  meta,
  back,
  tools,
  figures,
  note,
  actions,
  children,
}: {
  title: React.ReactNode;
  /** Lo que va debajo del título: fecha, líder, una frase. */
  meta?: React.ReactNode;
  back?: { href: string; label: string };
  /** Un botón secundario a la altura del enlace de volver. */
  tools?: React.ReactNode;
  /** Las cifras de la pantalla (ver `Figures`). */
  figures?: React.ReactNode;
  /** Una línea propia bajo las cifras: la misión del grupo. */
  note?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="border-b border-line px-4 pb-6 pt-3 sm:px-8 lg:py-5 print:hidden">
        {/* En el celular los dos bloques de dentro son `contents`: sus piezas se
            colocan directamente en esta rejilla, en el orden de `order-*`. */}
        <div className="wide grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4">
          {back ? (
            <Link
              href={back.href}
              className={`order-1 -ml-2 mb-2 inline-flex min-h-9 max-w-full items-center gap-1.5 justify-self-start rounded-full px-2 text-sm font-semibold text-muted transition hover:bg-surface-2 hover:text-fg lg:mb-0 ${
                tools ? "" : "col-span-2 lg:col-span-1"
              }`}
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{back.label}</span>
            </Link>
          ) : null}

          <div
            className={`contents items-center gap-x-10 lg:grid lg:grid-cols-1 xl:grid-cols-[minmax(0,max-content)_max-content_minmax(0,1fr)] ${
              back ? "lg:order-3 lg:col-span-2 lg:mt-3" : "lg:order-1"
            } ${
              // Solo en un monitor ancho cabe la nota en la misma fila.
              note
                ? "min-[112rem]:grid-cols-[minmax(0,max-content)_max-content_minmax(20rem,1fr)]"
                : ""
            }`}
          >
            <div className="order-3 col-span-2 lg:col-span-1">
              <h1 className="hero-title break-words">{title}</h1>
              {meta ? (
                <div className="mt-2 text-[15px] leading-snug text-muted">{meta}</div>
              ) : null}
            </div>
            {figures ? (
              <div className="order-4 col-span-2 mt-5 lg:col-span-1 xl:mt-0 xl:border-l xl:border-line xl:pl-10">
                {figures}
              </div>
            ) : null}
            {note ? (
              <div className="order-5 col-span-2 mt-5 empty:hidden lg:col-span-1 xl:col-span-3 min-[112rem]:col-span-1 min-[112rem]:mt-0">
                {note}
              </div>
            ) : null}
          </div>

          <div className="contents flex-wrap items-center justify-end gap-2 lg:order-2 lg:flex lg:self-start xl:self-center">
            {tools ? (
              <div className={`order-2 mb-2 lg:order-none lg:mb-0 ${back ? "" : "col-start-2"}`}>
                {tools}
              </div>
            ) : null}
            {actions ? (
              <div className="order-6 col-span-2 mt-5 flex flex-wrap items-center gap-2 lg:contents">
                {actions}
              </div>
            ) : null}
            {/* En el celular está en la barra de arriba, junto a la marca. */}
            <div className="hidden lg:block">
              <ThemeButton />
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 px-4 pb-32 pt-6 sm:px-8 lg:pb-16 print:p-0">
        <div className="wide">{children}</div>
      </div>
    </>
  );
}

/** La fila de cifras de la cabecera: el número manda y debajo dice qué es. */
export function Figures({
  items,
}: {
  items: {
    label: string;
    value: React.ReactNode;
    /** Un dato corto tras el nombre: "70%". */
    detail?: string | null;
  }[];
}) {
  return (
    <dl className="flex flex-wrap gap-x-7 gap-y-4 sm:gap-x-9 xl:flex-nowrap">
      {items.map((item) => (
        <div key={item.label} className="flex flex-col-reverse justify-end">
          <dt className="whitespace-nowrap text-[13px] text-muted">
            {item.label}
            {item.detail ? <span className="font-bold"> · {item.detail}</span> : null}
          </dt>
          <dd className="whitespace-nowrap font-display text-2xl font-bold leading-tight text-brand sm:text-3xl">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** El encabezado de cada parte de una pantalla. */
export function SectionHeader({
  title,
  count,
  description,
  action,
}: {
  title: string;
  count?: number;
  description?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h2 className="section-title">
          {title}
          {count !== undefined ? (
            <>
              {" "}
              <span className="font-semibold text-muted">({count})</span>
            </>
          ) : null}
        </h2>
        {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
