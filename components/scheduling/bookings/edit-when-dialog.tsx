"use client";

/**
 * «Cambiar fecha y hora» desde el panel de una reunión (diciembre 2026). Es lo mismo que arrastrarla en el
 * calendario: llama a `rescheduleAsHost` (queda «Reagenda», avisa al invitado, mueve el evento de Google y recalcula
 * los recordatorios). Sirve donde no se puede arrastrar: la Lista, el Kanban y el celular.
 *
 * Si el horario no está disponible, ofrece los próximos libres o «Moverla igual» (los mismos textos que el arrastre,
 * `classifyRescheduleError`). La duración se conserva.
 */

import { useEffect, useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { rescheduleAsHost } from "@/lib/actions/scheduling/bookings";
import { classifyRescheduleError, rescheduleEffects } from "@/lib/scheduling/booking-drag";
import { formatDateTimeWithZone } from "@/lib/scheduling/booker/format";
import { dateInTz, minutesOfDayInTz, minutesToWallTime, wallClockToUtc } from "@/lib/scheduling/time/tz";
import type { DateString, WallTime } from "@/lib/scheduling/types";
import { TimezoneSelect } from "@/components/ui/timezone-select";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** El instante elegido (UTC) o null si falta algo. */
function chosenStart(date: string, time: string, tz: string): string | null {
  if (!DATE_RE.test(date) || !TIME_RE.test(time)) return null;
  const d = wallClockToUtc(date as DateString, time as WallTime, tz);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function EditWhenDialog({
  booking,
  timezone,
  timeFormat,
  onClose,
  onDone,
}: {
  booking: { id: string; startAt: string; inviteeTimezone: string; syncStatus: string; contactName: string | null; title: string };
  timezone: string;
  timeFormat: "12h" | "24h";
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const router = useRouter();
  const ids = useId();
  const [tz, setTz] = useState(timezone);
  const [date, setDate] = useState(() => dateInTz(booking.startAt, timezone));
  const [time, setTime] = useState(() => minutesToWallTime(minutesOfDayInTz(booking.startAt, timezone)));
  const [reason, setReason] = useState("");
  const [ignore, setIgnore] = useState(false);
  const [offerIgnore, setOfferIgnore] = useState(false);
  const [alternatives, setAlternatives] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  // Cambiar la zona conserva el instante: se reescriben día y hora en la zona nueva.
  function changeTz(next: string) {
    const current = chosenStart(date, time, tz);
    setTz(next);
    if (current) {
      setDate(dateInTz(current, next));
      setTime(minutesToWallTime(minutesOfDayInTz(current, next)));
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const startUtc = chosenStart(date, time, tz);
  const unchanged = startUtc !== null && new Date(startUtc).getTime() === new Date(booking.startAt).getTime();

  function resetWarnings() {
    setError(null);
    setOfferIgnore(false);
    setIgnore(false);
    setAlternatives([]);
  }

  function save(at: string | null = startUtc) {
    if (!at) {
      setError("Elegí el día y la hora.");
      return;
    }
    setError(null);
    start(async () => {
      const result = await rescheduleAsHost({ bookingId: booking.id, startUtc: at, ignoreAvailability: ignore || undefined, reason: reason.trim() || null });
      if (result.ok) {
        router.refresh();
        onDone("Reunión movida");
        return;
      }
      const kind = classifyRescheduleError(result.error);
      setError(result.error);
      setOfferIgnore(kind === "outside_availability");
      setAlternatives(result.alternatives ?? []);
    });
  }

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4" onClick={() => !busy && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${ids}-title`}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-border bg-card p-4"
      >
        <p id={`${ids}-title`} className="font-medium">
          Cambiar fecha y hora
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {booking.contactName || "Sin nombre"} · {booking.title}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">Ahora: {formatDateTimeWithZone(booking.startAt, timezone, timeFormat)}</p>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <div>
            <label htmlFor={`${ids}-date`} className="text-xs text-muted-foreground">
              Día
            </label>
            <input
              id={`${ids}-date`}
              type="date"
              value={date}
              disabled={busy}
              onChange={(e) => {
                setDate(e.target.value as DateString);
                resetWarnings();
              }}
              className="mt-1 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor={`${ids}-time`} className="text-xs text-muted-foreground">
              Hora
            </label>
            <input
              id={`${ids}-time`}
              type="time"
              value={time}
              disabled={busy}
              onChange={(e) => {
                setTime(e.target.value as WallTime);
                resetWarnings();
              }}
              className="mt-1 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
            />
          </div>
        </div>
        <label htmlFor={`${ids}-tz`} className="mt-2 block text-xs text-muted-foreground">
          Zona horaria de la hora que escribiste
        </label>
        <TimezoneSelect id={`${ids}-tz`} value={tz} onChange={changeTz} disabled={busy} className="mt-1 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm" />
        {startUtc && (
          <p className="mt-2 text-xs text-muted-foreground">
            Para el invitado: {formatDateTimeWithZone(startUtc, booking.inviteeTimezone, timeFormat)}
            {tz !== timezone && <> · Para vos: {formatDateTimeWithZone(startUtc, timezone, timeFormat)}</>}
          </p>
        )}

        <label htmlFor={`${ids}-reason`} className="mt-3 block text-xs text-muted-foreground">
          Motivo (opcional)
        </label>
        <textarea
          id={`${ids}-reason`}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={busy}
          rows={2}
          className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
        />

        <div className="mt-3">
          <p className="text-xs font-medium text-muted-foreground">Qué va a pasar</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
            {rescheduleEffects(booking.syncStatus).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>

        {error && (
          <p role="alert" className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 p-2 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        {alternatives.length > 0 && (
          <div role="group" aria-label="Próximos horarios libres" className="mt-2">
            <p className="text-xs font-medium text-muted-foreground">Próximos horarios libres: elegí uno para moverla ahí.</p>
            <ul className="mt-1 flex flex-wrap gap-2">
              {alternatives.map((alt) => (
                <li key={alt}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setDate(dateInTz(alt, tz));
                      setTime(minutesToWallTime(minutesOfDayInTz(alt, tz)));
                      resetWarnings();
                    }}
                    className="rounded-md border border-border bg-background px-2.5 py-1 text-sm hover:border-primary-edge focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-edge"
                  >
                    {formatDateTimeWithZone(alt, tz, timeFormat)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {offerIgnore && (
          <label className="mt-2 flex cursor-pointer items-start gap-2 text-sm">
            <input type="checkbox" checked={ignore} onChange={(e) => setIgnore(e.target.checked)} className="mt-0.5 h-4 w-4 accent-current" />
            <span>Moverla igual (ignorar la disponibilidad)</span>
          </label>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-50">
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => save()}
            disabled={busy || !startUtc || unchanged || (offerIgnore && !ignore)}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Guardar
          </button>
        </div>
      </div>
    </div>
  );
}
