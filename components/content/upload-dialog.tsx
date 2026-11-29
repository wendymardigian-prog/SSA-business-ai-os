"use client";

import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Loader2, Upload, X, XCircle } from "lucide-react";
import { hasDraggedFiles, type UploadItem } from "@/lib/content/upload-queue";
import { cn } from "@/lib/utils";

/**
 * La ventana «Subir archivos» de una pieza: una zona grande para arrastrar
 * (que también se cliquea) y «Elegir de mi dispositivo».
 *
 * No sube nada: le pasa los archivos a `MediaUploader` (`onFiles`) y muestra la
 * cola que él le devuelve. El selector de archivos también vive en el uploader
 * (`onPick`), así hay un solo `<input type="file">`.
 *
 * Va con `createPortal` al `body` para quedar encima del drawer de la pieza.
 */
export function UploadDialog({
  open,
  onClose,
  onPick,
  onFiles,
  items,
}: {
  open: boolean;
  onClose: () => void;
  onPick: () => void;
  onFiles: (files: File[]) => void;
  items: UploadItem[];
}) {
  const titleId = useId();
  const zoneRef = useRef<HTMLButtonElement>(null);
  const [dragging, setDragging] = useState(false);

  // `onClose` cambia en cada render del uploader (con cada avance): se lee de
  // un ref para no volver a enfocar la zona en cada actualizacion.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    zoneRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  // Que soltar en cualquier parte de la ventana no abra el archivo en otra pestaña.
  const swallow = (e: DragEvent) => {
    if (hasDraggedFiles(e.dataTransfer?.types)) e.preventDefault();
  };

  function onDrop(e: DragEvent<HTMLElement>) {
    if (!hasDraggedFiles(e.dataTransfer?.types)) return;
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const files = [...(e.dataTransfer.files ?? [])];
    if (files.length > 0) onFiles(files);
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4"
      role="presentation"
      onDragOver={swallow}
      onDrop={swallow}
    >
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-border bg-card p-5 shadow-lg sm:max-w-xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="text-base font-semibold">
            Subir archivos
          </h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-lg p-1 text-muted-foreground hover:bg-accent">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <button
          ref={zoneRef}
          type="button"
          onClick={onPick}
          onDragOver={(e) => {
            if (!hasDraggedFiles(e.dataTransfer?.types)) return;
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            "mt-4 flex min-h-56 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-edge",
            dragging ? "border-primary-edge bg-muted" : "border-border hover:bg-muted/50",
          )}
        >
          <Upload className={cn("h-9 w-9", dragging ? "text-primary-ink" : "text-muted-foreground")} aria-hidden />
          <span className="text-sm font-semibold">Arrastrá tus archivos acá</span>
          <span className="text-sm text-muted-foreground">o hacé clic para elegirlos</span>
          <span className="mt-2 max-w-sm text-xs text-muted-foreground">
            Imágenes (JPG, PNG, WebP, GIF), videos (MP4, MOV) o PDF. Podés subir varios a la vez.
          </span>
        </button>

        <div className="mt-3 flex justify-center">
          <button
            type="button"
            onClick={onPick}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-background px-3 text-sm font-medium hover:bg-accent"
          >
            Elegir de mi dispositivo
          </button>
        </div>

        <ul aria-live="polite" aria-label="Archivos para subir" className="mt-4 space-y-1.5 empty:hidden">
          {items.map((item) => (
            <li key={item.key} className="rounded-lg border border-border px-3 py-2 text-sm">
              <div className="flex items-center gap-2">
                <StatusIcon status={item.status} />
                <span className="min-w-0 flex-1 truncate" title={item.name}>
                  {item.name}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{statusText(item)}</span>
              </div>
              {item.status === "uploading" && item.progress !== null && (
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <div className="h-full bg-primary transition-all" style={{ width: `${item.progress}%` }} />
                </div>
              )}
              {item.error && (
                <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {item.error}
                </p>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}

function StatusIcon({ status }: { status: UploadItem["status"] }) {
  if (status === "uploading") return <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />;
  if (status === "done") return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />;
  if (status === "error") return <XCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden />;
  return <span className="h-4 w-4 shrink-0 rounded-full border border-border" aria-hidden />;
}

function statusText(item: UploadItem): string {
  switch (item.status) {
    case "waiting":
      return "En espera";
    case "uploading":
      return item.progress !== null ? `Subiendo ${item.progress}%` : "Subiendo…";
    case "done":
      return "Listo";
    case "error":
      return "No se subió";
  }
}
