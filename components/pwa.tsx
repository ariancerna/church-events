"use client";

import { useEffect, useState } from "react";
import { Download, Share, SquarePlus, X } from "lucide-react";

import { Modal } from "@/components/modal";

/**
 * Todo lo relacionado con instalar la app en el celular (PWA).
 *
 * Dos piezas:
 *  - `ServiceWorkerRegistration`: registra /sw.js. Sin él, Android no ofrece
 *    instalar nada.
 *  - `InstallButton`: el botón "Instalar app". En Android se apoya en el
 *    evento del navegador; en iPhone eso no existe, así que se explican los
 *    pasos, que es justo lo que la gente no encuentra sola.
 */

// ---------------------------------------------------------------------------

export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // El navegador solo permite service workers en HTTPS (o en localhost). En
    // pruebas por IP de la red local esto falla, y no pasa nada: la app
    // funciona igual, solo que no se puede instalar.
    navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.warn("[pwa] no se pudo registrar el service worker:", error);
    });
  }, []);

  return null;
}

// ---------------------------------------------------------------------------

/** Evento propio de Chrome/Edge/Samsung Internet; no está en los tipos de TS. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/** Va siempre sobre el marco azul. `compact` deja solo el icono, sin texto. */
export function InstallButton({ compact = false }: { compact?: boolean }) {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    // Ya está instalada: se está viendo desde la app, no desde el navegador.
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      // Safari en iOS no soporta display-mode y usa esto en su lugar.
      (window.navigator as { standalone?: boolean }).standalone === true;
    if (standalone) {
      setInstalled(true);
      return;
    }

    const ua = window.navigator.userAgent;
    // El iPad se anuncia como Mac, así que se comprueba también el táctil.
    setIsIos(
      /iPad|iPhone|iPod/.test(ua) ||
        (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1),
    );

    const onPrompt = (event: Event) => {
      // Sin esto, Chrome muestra su propio aviso abajo y no deja elegir cuándo.
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  // Ya instalada, o un navegador de escritorio que no ofrece instalarla.
  if (installed || (!promptEvent && !isIos)) return null;

  async function onClick() {
    if (isIos) {
      setShowIosHelp(true);
      return;
    }
    if (!promptEvent) return;
    await promptEvent.prompt();
    await promptEvent.userChoice;
    // El evento solo sirve una vez.
    setPromptEvent(null);
  }

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        className={
          compact
            ? "grid h-10 w-10 place-items-center rounded-full border border-white/25 bg-white/10 text-white transition hover:bg-white/20"
            : "btn-glass btn-sm w-full"
        }
        title="Instalar la app en este dispositivo"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        <span className={compact ? "sr-only" : undefined}>Instalar app</span>
      </button>

      {showIosHelp ? (
        <Modal title="Instalar en tu iPhone" onClose={() => setShowIosHelp(false)}>
          <div className="space-y-4 text-sm">
            <p className="text-muted">
              Safari no tiene un botón automático, pero son tres toques:
            </p>

            <ol className="space-y-3">
              <IosStep n={1} icon={<Share className="h-5 w-5" aria-hidden="true" />}>
                Toca <strong>Compartir</strong>, el cuadrito con la flecha hacia
                arriba (abajo en Safari, o arriba a la derecha).
              </IosStep>
              <IosStep n={2} icon={<SquarePlus className="h-5 w-5" aria-hidden="true" />}>
                Baja en la lista y elige{" "}
                <strong>Añadir a pantalla de inicio</strong>.
              </IosStep>
              <IosStep n={3} icon={<span aria-hidden="true">✓</span>}>
                Toca <strong>Añadir</strong>. El icono queda junto a tus otras
                apps.
              </IosStep>
            </ol>

            <p className="text-muted">
              Tiene que ser desde <strong>Safari</strong>. Si abriste el enlace
              dentro de WhatsApp o Chrome, ábrelo primero en Safari.
            </p>

            <div className="flex justify-end">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowIosHelp(false)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Cerrar
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}

function IosStep({
  n,
  icon,
  children,
}: {
  n: number;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-start gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/12 font-semibold text-brand">
        {n}
      </span>
      <span className="flex flex-1 items-start gap-2 pt-1">
        <span className="shrink-0 text-brand">{icon}</span>
        <span>{children}</span>
      </span>
    </li>
  );
}
