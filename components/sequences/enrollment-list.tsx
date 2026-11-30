"use client";

import { useViewerTimezone } from "@/components/dashboard-chrome";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Users, XCircle, Play, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { cancelEnrollment, resumeEnrollment } from "@/lib/actions/sequences";
import { ActionError, formatDateTime } from "@/components/contacts/ui";
import { enrollmentStatusStyle, isEmailPause, isResumable, pauseGroup, pauseReasonLabel, type PauseGroup } from "@/lib/sequences/labels";
import type { SequenceEnrollmentStatus } from "@/lib/types/database";
import { ClickableBox } from "@/components/ui/clickable-row";
import { Tip } from "@/components/ui/tooltip";

export interface EnrollmentRow {
  id: string;
  contactId: string;
  contactName: string;
  currentStepIndex: number;
  status: SequenceEnrollmentStatus;
  pausedReason: string | null;
  enrolledAt: string;
  hasOpenCollision: boolean;
}

export function EnrollmentList({
  enrollments,
  canManage,
  action,
}: {
  enrollments: EnrollmentRow[];
  canManage: boolean;
  /** Botón de inscribir, que arma la página (necesita datos del servidor). */
  action?: React.ReactNode;
}) {
  const timeZone = useViewerTimezone();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  // Suscripcion a emails: las pausas por la baja se distinguen de "no contactar" y se pueden filtrar.
  const [pauseFilter, setPauseFilter] = useState<"all" | PauseGroup>("all");
  const anyPaused = enrollments.some((e) => e.status === "paused");
  const shown = pauseFilter === "all" ? enrollments : enrollments.filter((e) => e.status === "paused" && pauseGroup(e.pausedReason) === pauseFilter);

  function run(id: string, fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(id);
    setError(null);
    startTransition(async () => {
      const result = await fn();
      setBusy(null);
      if (!result.ok) {
        setError(result.error ?? "No se pudo completar la acción");
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="px-4 py-6 md:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Inscriptos</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Los contactos que pasaron por esta secuencia
            </p>
          </div>
          {action}
        </div>

        {anyPaused && (
          <label className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
            Mostrar
            <select
              value={pauseFilter}
              onChange={(e) => setPauseFilter(e.target.value as "all" | PauseGroup)}
              className="rounded-lg border border-input bg-background px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="all">Todas las inscripciones</option>
              <option value="email">Pausadas por la baja de emails</option>
              <option value="opt_out">Pausadas por «no contactar»</option>
              <option value="other">Pausadas por otro motivo</option>
            </select>
          </label>
        )}

        <ActionError message={error} />

        {enrollments.length === 0 ? (
          <div className="mt-6 rounded-lg border border-dashed border-border p-8 text-center">
            <Users className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-2 text-sm text-muted-foreground">
              Todavía no hay nadie inscripto
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {canManage
                ? "Podés inscribir a alguien desde acá, desde su ficha, o dejar que lo haga un flow con el nodo «Inscribir en secuencia»."
                : "Los contactos entran desde un flow o los inscribe alguien con permiso para editar secuencias."}
            </p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-border rounded-lg border border-border">
            {shown.length === 0 && (
              <p className="px-4 py-6 text-center text-sm text-muted-foreground">No hay inscripciones pausadas por ese motivo.</p>
            )}
            {shown.map((enrollment) => {
              const status = enrollmentStatusStyle(enrollment.status);
              const reason = pauseReasonLabel(enrollment.pausedReason);
              const working = busy === enrollment.id;

              return (
                <ClickableBox key={enrollment.id} href={`/dashboard/contacts/${enrollment.contactId}`} className="flex items-center gap-4 px-4 py-3 hover:bg-accent/40">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {/* La fila es la persona: abre su ficha (docs/tablas.md). El nombre es texto. */}
                      <span className="truncate text-sm font-medium">{enrollment.contactName}</span>
                      {isEmailPause(enrollment.pausedReason) && (
                        <span className="inline-flex shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-800 dark:bg-red-900/30 dark:text-red-300">
                          Email
                        </span>
                      )}
                      {enrollment.hasOpenCollision && (
                        <span className="inline-flex shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-900/30 dark:text-amber-400">
                          Colisión
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Paso {enrollment.currentStepIndex + 1}
                      <span className="mx-1.5">·</span>
                      Inscripto el {formatDateTime(enrollment.enrolledAt, timeZone)}
                      {reason && (
                        <>
                          <span className="mx-1.5">·</span>
                          {reason}
                        </>
                      )}
                    </p>
                  </div>

                  <span
                    className={cn(
                      "inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
                      status.classes
                    )}
                  >
                    {status.label}
                  </span>

                  {canManage && isResumable(enrollment.status, enrollment.pausedReason) && (
                    <Tip content="Reanudar la inscripción">
                      <button
                        onClick={() => run(enrollment.id, () => resumeEnrollment(enrollment.id))}
                        disabled={working}
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-emerald-50 hover:text-emerald-600 disabled:opacity-50 dark:hover:bg-emerald-900/20 dark:hover:text-emerald-400"
                        aria-label={`Reanudar la inscripción de ${enrollment.contactName}`}
                      >
                        {working ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </Tip>
                  )}

                  {canManage &&
                    (enrollment.status === "active" || enrollment.status === "paused") && (
                      <Tip content="Sacar de la secuencia">
                        <button
                          onClick={() => run(enrollment.id, () => cancelEnrollment(enrollment.id))}
                          disabled={working}
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-900/20 dark:hover:text-red-400"
                          aria-label={`Sacar a ${enrollment.contactName} de la secuencia`}
                        >
                          {working ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </Tip>
                    )}
                </ClickableBox>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
