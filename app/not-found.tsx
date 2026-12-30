import Link from "next/link";

import { CrownMark } from "@/components/logo";

export default function NotFound() {
  return (
    <main className="frame flex min-h-dvh flex-col items-start justify-center px-6 sm:px-16">
      <span className="relative">
        <span className="ripples" aria-hidden="true" />
        <CrownMark className="h-14" />
      </span>
      <h1 className="hero-title mt-8 max-w-[14ch]">No encontramos esta página</h1>
      <p className="on-frame mt-4 max-w-md">
        Puede que el enlace esté mal, que el contenido se haya eliminado o que no
        tengas permiso para verlo.
      </p>
      <Link href="/" className="btn-hero mt-8">
        Ir al inicio
      </Link>
    </main>
  );
}
