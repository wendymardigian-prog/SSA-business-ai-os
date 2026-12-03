"use client";

import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { BusinessTimeNote, useBusinessTimeZone } from "@/components/ui/business-time-note";
import { formatInstantIn, zoneLabel } from "@/lib/business-time";
import { loadBookingTriggerOptions } from "@/lib/actions/scheduling/trigger-options";
import { describeSchedule, MAX_LATE_MINUTES, nextOccurrence, WEEKDAY_LABELS, weekdayShort } from "@/lib/scheduled-flows/schedule";
import { describeDailyAgenda, parseDailyAgendaConfig, type AgendaDay } from "@/lib/scheduled-flows/daily-agenda";
import { MultiPick } from "./multi-pick";
import { useTeamOptions } from "./use-trigger-options";

type Option = { value: string; label: string };

/** La semana como se lee acá: de lunes a domingo. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

const inputClass =
  "w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring";

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted p-1" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
            value === option.value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/**
 * El panel de «Agenda del día de cada persona»: cuándo sale (hora del negocio, todos los días o ciertos días), qué día
 * muestra (hoy o mañana), qué áreas y qué personas. Vacío = todas.
 */
export function DailyAgendaTriggerPanel({ data, onChange }: { data: Record<string, unknown>; onChange: (data: Record<string, unknown>) => void }) {
  const businessZone = useBusinessTimeZone();
  const team = useTeamOptions();
  const [areas, setAreas] = useState<Option[] | null | undefined>(undefined);
  const config = parseDailyAgendaConfig(data);
  const schedule = config.schedule;

  useEffect(() => {
    let alive = true;
    loadBookingTriggerOptions()
      .then((r) => alive && setAreas(r.ok ? r.areas.map((a) => ({ value: a.id, label: a.name })) : null))
      .catch(() => alive && setAreas(null));
    return () => {
      alive = false;
    };
  }, []);

  const next = useMemo(() => (businessZone ? nextOccurrence(schedule, new Date(), businessZone) : null), [schedule, businessZone]);

  const set = (patch: Record<string, unknown>) => {
    const out = { ...data, ...patch };
    for (const [key, value] of Object.entries(patch)) if (value === undefined) delete out[key];
    onChange(out);
  };

  const toggleDay = (day: number) => {
    const days = schedule.weekdays.includes(day) ? schedule.weekdays.filter((d) => d !== day) : [...schedule.weekdays, day].sort((a, b) => a - b);
    set({ weekdays: days.length > 0 ? days : undefined });
  };

  return (
    <div className="space-y-4 rounded-lg border border-border p-3">
      <div>
        <p className="mb-2 text-xs font-semibold text-foreground">Cuándo sale</p>
        <Segmented
          label="Cada cuánto"
          value={schedule.repeat === "weekly" ? "weekly" : "daily"}
          options={[
            { value: "daily", label: "Todos los días" },
            { value: "weekly", label: "Ciertos días" },
          ]}
          onChange={(repeat) => set({ repeat, weekdays: repeat === "weekly" ? (schedule.weekdays.length > 0 ? schedule.weekdays : [1, 2, 3, 4, 5]) : undefined })}
        />
      </div>

      {schedule.repeat === "weekly" && (
        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-foreground">Qué días</legend>
          <div className="flex flex-wrap gap-1">
            {WEEK_ORDER.map((day) => {
              const on = schedule.weekdays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={on}
                  aria-label={WEEKDAY_LABELS[day]}
                  onClick={() => toggleDay(day)}
                  className={cn(
                    "min-w-10 rounded-md border px-2 py-1.5 text-xs font-medium capitalize transition-colors",
                    on ? "border-primary-edge bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  {weekdayShort(day)}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <div>
        <label htmlFor="da-time" className="mb-1.5 block text-xs font-medium text-foreground">Hora</label>
        <input id="da-time" type="time" value={schedule.time ?? ""} onChange={(e) => set({ time: e.target.value || undefined })} className={inputClass} />
        <BusinessTimeNote className="mt-1.5" instant={next} times={[schedule.time]} />
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold text-foreground">Qué reuniones muestra</p>
        <Segmented<AgendaDay>
          label="Qué día"
          value={config.day}
          options={[
            { value: "today", label: "Las de hoy" },
            { value: "tomorrow", label: "Las de mañana" },
          ]}
          onChange={(day) => set({ day })}
        />
      </div>

      {areas === null && <p role="alert" className="text-xs text-destructive">No pude cargar las áreas de la agenda. Cerrá el panel y volvé a abrirlo.</p>}
      <MultiPick
        label="Solo estas áreas"
        value={config.areaIds}
        options={areas ?? []}
        loaded={areas !== undefined}
        onChange={(next) => set({ areaIds: next.length ? next : undefined })}
        hint="Sin elegir, todas las áreas."
      />
      {team === null && <p role="alert" className="text-xs text-destructive">No pude cargar el equipo.</p>}
      <MultiPick
        label="Solo estas personas"
        value={config.memberIds}
        options={team ?? []}
        loaded={team !== undefined}
        onChange={(next) => set({ memberIds: next.length ? next : undefined })}
        hint="Sin elegir, todas las que atienden reuniones."
      />

      <div className="rounded-md bg-muted px-3 py-2 text-xs text-foreground">
        <p className="font-medium">{describeDailyAgenda(data, describeSchedule)}</p>
        {businessZone && next && (
          <p className="mt-0.5 text-muted-foreground">
            Próxima vez: {formatInstantIn(next, businessZone)} ({zoneLabel(businessZone, next)})
          </p>
        )}
      </div>

      <p className="text-[11px] text-muted-foreground">
        Corre una vez por cada persona que tiene al menos una reunión activa ese día; a quien no tiene ninguna no le llega
        nada. Usá «Enviar WhatsApp a un número» con {"{{member.whatsapp}}"} (el WhatsApp de su perfil, en Mi cuenta) y en el
        texto {"{{agenda.list}}"}: cada reunión con el nombre del lead, la hora en la zona de quien atiende y el link a su
        WhatsApp. También quedan {"{{member.name}}"}, {"{{agenda.date}}"}, {"{{agenda.count}}"} y {"{{agenda.first_time}}"}.
        Se agenda al publicar; si el sistema no pudo correrla a tiempo, la corre hasta {MAX_LATE_MINUTES / 60} horas tarde.
      </p>
    </div>
  );
}
