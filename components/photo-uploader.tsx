"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, ImagePlus, TriangleAlert } from "lucide-react";

import { uploadPhoto } from "@/lib/photo-upload";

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
    setUploading(true);
    setStatus({ type: "idle" });
    setProgress({ done: 0, total: list.length });

    let ok = 0;
    let lastError: string | null = null;

    for (const file of list) {
      try {
        await uploadPhoto(uploadCode, file, uploaderName.trim());
        ok++;
      } catch (e) {
        lastError = e instanceof Error ? e.message : "No se pudo subir la foto.";
      }
      setProgress((p) => ({ ...p, done: p.done + 1 }));
    }

    setUploading(false);
    if (inputRef.current) inputRef.current.value = "";

    if (ok > 0) router.refresh();
    if (!lastError) {
      setStatus({
        type: "ok",
        message:
          ok === 1 ? "¡Foto subida! Gracias." : `¡${ok} fotos subidas! Gracias.`,
      });
    } else {
      setStatus({
        type: "error",
        message:
          ok === 0 ? lastError : `Se subieron ${ok} de ${list.length}. ${lastError}`,
      });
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
        aria-label="Elegir fotos"
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={(e) => onFiles(e.target.files)}
        disabled={uploading}
      />

      <button
        type="button"
        className="btn-primary min-h-14 w-full text-lg"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
      >
        <ImagePlus className="h-5 w-5" aria-hidden="true" />
        {uploading
          ? `Subiendo ${progress.done + 1} de ${progress.total}…`
          : "Elegir fotos"}
      </button>

      <p className="mt-2 text-center text-xs text-muted">
        JPG, PNG, WEBP o HEIC · puedes elegir varias
      </p>

      {status.message ? (
        <p
          role="status"
          className={`mt-3 flex items-start gap-2 rounded-xl px-3.5 py-3 text-sm font-medium ${
            status.type === "ok"
              ? "bg-emerald-500/12 text-ok"
              : "bg-red-500/10 text-bad"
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
