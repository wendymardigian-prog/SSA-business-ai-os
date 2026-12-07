"use client";

/**
 * El usuario de agenda del negocio (00557, P8): va en el link de los eventos rotatorios,
 * `/calendario/<usuario del negocio>/<evento>`. Lo edita quien tiene `scheduling.team_events`.
 * No puede repetir el usuario de ninguna persona ni de otro negocio. Cambiarlo con rotatorios
 * activos pide confirmar; los links anteriores siguen funcionando.
 */

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Notice } from "@/components/agents/fields";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { validateUsername } from "@/lib/scheduling/profile";
import { saveBusinessUsername } from "@/lib/actions/scheduling/round-robin";

export function BusinessUsernameSection({ initial, publicBase }: { initial: string | null; publicBase: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initial ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const check = validateUsername(value);
  const dirty = value.trim().toLowerCase() !== (initial ?? "");

  function save(confirmBrokenLinks = false) {
    setError(null);
    setSaved(false);
    start(async () => {
      const r = await saveBusinessUsername({ username: value, confirmBrokenLinks });
      if (!r.ok) {
        if (r.needsConfirmation) setConfirm(r.error);
        else setError(r.error);
        return;
      }
      setSaved(true);
      router.refresh();
    });
  }

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="text-sm font-semibold">Usuario de agenda del negocio</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Va en el link de los eventos rotatorios, los que reparten las reservas entre el equipo. No puede ser igual al usuario de una persona.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center rounded-lg border border-input bg-background">
          <span className="hidden truncate pl-3 text-xs text-muted-foreground sm:inline">{publicBase}</span>
          <input
            aria-label="Usuario de agenda del negocio"
            value={value}
            onChange={(e) => {
              setValue(e.target.value.toLowerCase());
              setSaved(false);
            }}
            maxLength={40}
            spellCheck={false}
            placeholder="mi-negocio"
            className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => save()}
          disabled={pending || !dirty || !check.ok}
          className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          {pending ? "Guardando…" : "Guardar"}
        </button>
      </div>
      {value.length > 0 && !check.ok && <p className="mt-1 text-xs text-red-600">{check.message}</p>}
      {initial && dirty && check.ok && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">Cambia el link de los eventos rotatorios. Los links anteriores siguen funcionando.</p>}
      {saved && <Notice tone="success">Guardado</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      <ConfirmDialog
        open={confirm !== null}
        title="Cambiar el usuario del negocio"
        message={confirm ?? ""}
        confirmLabel="Cambiar"
        cancelLabel="Dejar como estaba"
        onConfirm={() => {
          setConfirm(null);
          save(true);
        }}
        onCancel={() => setConfirm(null)}
      />
    </section>
  );
}
