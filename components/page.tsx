import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/**
 * Una pantalla: la portada sobre el marco azul y, debajo, la hoja con el
 * contenido. Todas las pantallas con sesión se arman con esto.
 */
export function Page({
  title,
  meta,
  back,
  tools,
  figure,
  figures,
  actions,
  children,
}: {
  title: React.ReactNode;
  /** Lo que va debajo del título: fecha, líder, una frase. */
  meta?: React.ReactNode;
  back?: { href: string; label: string };
  /** Un botón secundario a la altura del enlace de volver. */
  tools?: React.ReactNode;
  /** El anillo de la derecha. Las ondas de la portada salen de él. */
  figure?: React.ReactNode;
  /** Las cifras de la pantalla (ver `Figures`). */
  figures?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="relative px-4 pb-8 pt-3 sm:px-8 md:pb-10 md:pt-9 print:hidden">
        {figure ? null : (
          <span aria-hidden="true" className="absolute right-14 top-12 md:right-28 md:top-20">
            <span className="ripples" />
          </span>
        )}

        <div className="mx-auto w-full max-w-5xl">
          {back || tools ? (
            <div className="mb-2 flex items-center justify-between gap-3">
              {back ? (
                <Link
                  href={back.href}
                  className="on-frame -ml-2 inline-flex min-h-9 min-w-0 items-center gap-1.5 rounded-full px-2 text-sm font-semibold transition hover:bg-white/10"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{back.label}</span>
                </Link>
              ) : (
                <span />
              )}
              {tools}
            </div>
          ) : null}

          {/* En el celular el anillo acompaña al título; en pantallas anchas, a
              toda la portada. */}
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 sm:gap-x-10">
            <div>
              <h1 className="hero-title break-words">{title}</h1>
              {meta ? <div className="on-frame mt-2.5 text-[15px]">{meta}</div> : null}
            </div>
            {figure ? (
              <div className="relative sm:row-span-2 sm:self-center">
                <span className="ripples" aria-hidden="true" />
                {figure}
              </div>
            ) : null}
            {figures || actions ? (
              <div className={figure ? "col-span-2 sm:col-span-1" : "col-span-2"}>
                {figures}
                {actions ? (
                  <div className="mt-6 flex flex-wrap gap-2">{actions}</div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <div className="sheet px-4 pb-32 pt-6 sm:px-8 md:pb-16 md:pt-8 print:p-0">
        <div className="mx-auto w-full max-w-5xl">{children}</div>
      </div>
    </>
  );
}

/** La fila de cifras de una portada: el número manda y debajo dice qué es. */
export function Figures({
  items,
}: {
  items: { label: string; value: React.ReactNode }[];
}) {
  return (
    <dl className="mt-6 flex flex-wrap gap-x-7 gap-y-4 sm:gap-x-9">
      {items.map((item) => (
        <div key={item.label} className="flex flex-col-reverse justify-end">
          <dt className="on-frame text-[13px]">{item.label}</dt>
          <dd className="font-display text-2xl font-bold leading-tight sm:text-3xl">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** El encabezado de cada parte de la hoja. */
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
