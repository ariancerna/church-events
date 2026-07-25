"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, ImagePlus, TriangleAlert } from "lucide-react";

const MAX_BYTES = 10 * 1024 * 1024;

type Status = { type: "idle" | "ok" | "error"; message?: string };

/** Formulario público de subida de fotos. Permite elegir varias a la vez. */
export function PhotoUploader({ uploadCode }: { uploadCode: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploaderName, setUploaderName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [status, setStatus] = useState<Status>({ type: "idle" });

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;

    const list = Array.from(files);
    const tooBig = list.find((f) => f.size > MAX_BYTES);
    if (tooBig) {
      setStatus({
        type: "error",
        message: `"${tooBig.name}" pesa más de 10 MB. Elige una imagen más liviana.`,
      });
      return;
    }

    setUploading(true);
    setStatus({ type: "idle" });
    setProgress({ done: 0, total: list.length });

    let ok = 0;
    let lastError: string | null = null;

    for (const file of list) {
      const body = new FormData();
      body.append("file", file);
      if (uploaderName.trim()) body.append("uploaderName", uploaderName.trim());

      try {
        const response = await fetch(`/api/galeria/${uploadCode}`, {
          method: "POST",
          body,
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error ?? "No se pudo subir.");
        ok++;
      } catch (e) {
        lastError = e instanceof Error ? e.message : "No se pudo subir la foto.";
      }
      setProgress((p) => ({ ...p, done: p.done + 1 }));
    }

    setUploading(false);
    if (inputRef.current) inputRef.current.value = "";

    if (ok > 0) {
      setStatus({
        type: "ok",
        message:
          ok === 1 ? "¡Foto subida! Gracias." : `¡${ok} fotos subidas! Gracias.`,
      });
      router.refresh();
    } else {
      setStatus({ type: "error", message: lastError ?? "No se pudo subir." });
    }
  }

  return (
    <div className="card p-5">
      <label className="label" htmlFor="uploader-name">
        Tu nombre <span className="font-normal text-muted">(opcional)</span>
      </label>
      <input
        id="uploader-name"
        className="input mb-4"
        value={uploaderName}
        onChange={(e) => setUploaderName(e.target.value)}
        placeholder="Para saber quién tomó la foto"
        maxLength={80}
      />

      <input
        ref={inputRef}
        id="photo-input"
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={(e) => onFiles(e.target.files)}
        disabled={uploading}
      />

      <button
        type="button"
        className="btn-primary w-full"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
      >
        <ImagePlus className="h-5 w-5" aria-hidden="true" />
        {uploading
          ? `Subiendo ${progress.done + 1} de ${progress.total}…`
          : "Elegir fotos"}
      </button>

      <p className="mt-2 text-center text-xs text-muted">
        JPG, PNG, WEBP o HEIC · máximo 10 MB por foto · puedes elegir varias
      </p>

      {status.message ? (
        <p
          role="status"
          className={`mt-3 flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ring-1 ring-inset ${
            status.type === "ok"
              ? "bg-emerald-500/10 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300"
              : "bg-rose-500/10 text-rose-700 ring-rose-500/30 dark:text-rose-300"
          }`}
        >
          {status.type === "ok" ? (
            <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          {status.message}
        </p>
      ) : null}
    </div>
  );
}
