"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2 } from "lucide-react";

import { api } from "@/lib/api-client";
import { FormError, Modal } from "@/components/modal";

type Props = {
  url: string;
  title: string;
  /** Texto que explica exactamente qué se va a borrar. */
  description: string;
  label?: string;
  className?: string;
  /** En el celular deja solo el icono, donde no cabe la palabra. */
  compact?: boolean;
  /** Si se indica, después de borrar navega ahí en vez de refrescar. */
  redirectTo?: string;
};

export function DeleteButton({
  url,
  title,
  description,
  label = "Eliminar",
  className,
  compact = false,
  redirectTo,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function onConfirm() {
    setDeleting(true);
    setError(null);
    try {
      await api(url, { method: "DELETE" });
      setOpen(false);
      if (redirectTo) {
        router.push(redirectTo);
        router.refresh();
      } else {
        router.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error inesperado.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={className ?? "btn-danger btn-sm"}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        <span className={compact ? "sr-only sm:not-sr-only" : undefined}>{label}</span>
      </button>

      {open ? (
        <Modal title={title} onClose={() => setOpen(false)}>
          <div className="space-y-4">
            <p className="text-sm text-muted">{description}</p>
            <p className="text-sm font-semibold">Esta acción no se puede deshacer.</p>

            <FormError message={error} />

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setOpen(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-danger-solid"
                onClick={onConfirm}
                disabled={deleting}
              >
                {deleting ? "Eliminando…" : "Sí, eliminar"}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
