"use client";

import { useTransition } from "react";
import { Check, Loader2, X } from "lucide-react";
import { resolveAttendanceRequest, type AttendanceDecision } from "@/lib/actions/attendance-requests";

/**
 * «Confirmar asistencia» y «Rechazar» de un pedido de asistencia del portal, en su aviso. Confirmar marca la
 * asistencia y completa la tarea; Rechazar solo completa la tarea. El resultado lo muestra la pantalla.
 */
export function AttendanceButtons({ taskId, onDone }: { taskId: string; onDone: (result: { ok: boolean; text: string }) => void }) {
  const [pending, startTransition] = useTransition();

  function decide(decision: AttendanceDecision) {
    startTransition(async () => {
      const result = await resolveAttendanceRequest(taskId, decision);
      onDone(result.ok ? { ok: true, text: result.message } : { ok: false, text: result.error });
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => decide("confirm")}
        disabled={pending}
        className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 max-md:h-10"
      >
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Check className="h-3.5 w-3.5" aria-hidden />}
        Confirmar asistencia
      </button>
      <button
        type="button"
        onClick={() => decide("reject")}
        disabled={pending}
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium hover:bg-accent disabled:opacity-50 max-md:h-10"
      >
        <X className="h-3.5 w-3.5" aria-hidden />
        Rechazar
      </button>
    </>
  );
}
