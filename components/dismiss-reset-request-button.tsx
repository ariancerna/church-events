"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { X } from "lucide-react";

import { api } from "@/lib/api-client";
import { FormError, Modal } from "@/components/modal";

/**
 * Descarta una solicitud de contraseña sin cambiarle nada a nadie.
 *
 * Es la salida para lo que no se arregla editando un usuario: alguien escribió
 * mal su nombre, pidió ayuda dos veces, o ya se resolvió por teléfono.
 */
export function DismissResetRequestButton({
  id,
  identifier,
}: {
  id: string;
  identifier: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onConfirm() {
    setSaving(true);
    setError(null);
    try {
      await api(`/api/password-resets/${id}`, {
        method: "PATCH",
        body: { status: "DISMISSED" },
      });
      setOpen(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error inesperado.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn-secondary btn-sm"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        <X className="h-4 w-4" aria-hidden="true" />
        Descartar
      </button>

      {open ? (
        <Modal title="Descartar solicitud" onClose={() => setOpen(false)}>
          <div className="space-y-4">
            <p className="text-sm text-muted">
              Se quitará de la lista la solicitud de{" "}
              <span className="font-mono font-semibold text-fg">
                {identifier}
              </span>
              . No se le cambia la contraseña a nadie.
            </p>
            <p className="text-sm text-muted">
              Si la persona sigue sin poder entrar, tendrá que volver a
              solicitarlo.
            </p>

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
                className="btn-primary"
                onClick={onConfirm}
                disabled={saving}
              >
                {saving ? "Descartando…" : "Sí, descartar"}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
