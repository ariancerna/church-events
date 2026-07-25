import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-5xl font-bold text-muted">404</p>
      <h1 className="text-xl font-semibold">No encontramos esta página</h1>
      <p className="max-w-sm text-sm text-muted">
        Puede que el enlace esté mal, que el contenido se haya eliminado o que no
        tengas permiso para verlo.
      </p>
      <Link href="/" className="btn-primary">
        Ir a mi panel
      </Link>
    </main>
  );
}
