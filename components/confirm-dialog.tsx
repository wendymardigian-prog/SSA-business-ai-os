"use client";

import { useEffect, useRef, useState } from "react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  /**
   * Para lo que no se puede deshacer: la persona tiene que escribir este texto para
   * que se habilite el boton. Sin esto el dialogo es el de siempre.
   */
  requireText?: string;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  onConfirm,
  onCancel,
  requireText,
}: ConfirmDialogProps) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  const typedRef = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  const needsText = !!requireText?.trim();
  const textMatches = !needsText || typed.trim().toLowerCase() === requireText!.trim().toLowerCase();

  useEffect(() => {
    if (open) {
      if (needsText) typedRef.current?.focus();
      else confirmRef.current?.focus();
    }
  }, [open, needsText]);

  // Lo escrito se borra al cerrar, para que la proxima vez haya que escribirlo de nuevo.
  const cancel = () => {
    setTyped("");
    onCancel();
  };
  const confirm = () => {
    if (!textMatches) return;
    setTyped("");
    onConfirm();
  };

  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setTyped("");
        onCancel();
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="fixed inset-0 bg-black/50" onClick={cancel} />
      <div className="relative z-10 w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-lg">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        <p className="mt-2 text-sm text-muted-foreground">{message}</p>
        {needsText && (
          <label className="mt-3 block text-xs text-muted-foreground">
            Para confirmar, escribí <span className="font-semibold text-foreground">{requireText}</span>
            <input
              ref={typedRef}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") confirm();
              }}
              autoComplete="off"
              className="mt-1 block w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm text-foreground"
            />
          </label>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button
            onClick={cancel}
            className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:bg-accent transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            ref={confirmRef}
            onClick={confirm}
            disabled={!textMatches}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
              destructive
                ? "bg-red-600 hover:bg-red-700"
                : "bg-primary hover:opacity-90"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
