"use client";

/**
 * La sección «Reparto» de un evento rotatorio (00557, P2): a quién le toca la próxima reserva,
 * los participantes y las reglas.
 *
 * Cada cambio de un participante se guarda solo, de a uno (`createSaveQueue`, como el editor de
 * roles): si falla, ese control vuelve a su valor. Las reglas se guardan con su botón. Quien
 * participa pero no puede editar ve todo en solo lectura.
 */

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Info, MoreHorizontal } from "lucide-react";
import { Notice } from "@/components/agents/fields";
import { Switch } from "@/components/ui/switch";
import { Tip } from "@/components/ui/tooltip";
import { PersonAvatar } from "@/components/ui/person-avatar";
import { PortalMenu, PortalMenuItem } from "@/components/ui/portal-menu";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useViewerTimezone } from "@/components/dashboard-chrome";
import { formatDateTime, formatRelative } from "@/components/contacts/ui";
import { createSaveQueue } from "@/lib/roles/save-queue";
import { saveRoundRobinParticipant, saveRoundRobinSettings } from "@/lib/actions/scheduling/round-robin";
import type { RoundRobinPanel, RoundRobinPanelParticipant } from "@/lib/scheduling/round-robin/panel-types";
import {
  EXISTING_OWNER_LABEL,
  MAX_LEAD_MAX,
  MAX_LEAD_MIN,
  MODE_HELP,
  MODE_LABEL,
  ON_RESCHEDULE_LABEL,
  OWNER_ROLE_LABEL,
  PERIOD_LABEL,
  PRIORITY_MAX,
  PRIORITY_MIN,
  ROUND_ROBIN_EXISTING_OWNER,
  ROUND_ROBIN_MODES,
  ROUND_ROBIN_ON_RESCHEDULE,
  ROUND_ROBIN_OWNER_ROLES,
  ROUND_ROBIN_PERIODS,
  type RoundRobinExistingOwner,
  type RoundRobinMode,
  type RoundRobinOnReschedule,
  type RoundRobinOwnerRole,
  type RoundRobinPeriod,
} from "@/lib/scheduling/round-robin/settings";

const pill = (on: boolean) =>
  `rounded-full border px-3 py-1 text-sm ${on ? "border-primary-edge bg-primary/10 font-medium" : "border-border hover:bg-muted"}`;
const selectClass = "h-9 rounded-lg border border-input bg-background px-2 text-sm";

export function RoundRobinSection({ eventId, panel, readOnly }: { eventId: string; panel: RoundRobinPanel; readOnly: boolean }) {
  const router = useRouter();
  const timezone = useViewerTimezone();
  const queue = useRef(createSaveQueue());
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [participants, setParticipants] = useState<RoundRobinPanelParticipant[]>(panel.participants);
  const [adding, setAdding] = useState("");
  const [confirmRemove, setConfirmRemove] = useState<{ userId: string; message: string } | null>(null);

  // Reglas
  const s = panel.settings;
  const [mode, setMode] = useState<RoundRobinMode>(s.mode);
  const [maxLead, setMaxLead] = useState(s.max_lead);
  const [period, setPeriod] = useState<RoundRobinPeriod>(s.period);
  const [onReschedule, setOnReschedule] = useState<RoundRobinOnReschedule>(s.on_reschedule);
  const [existingOwner, setExistingOwner] = useState<RoundRobinExistingOwner>(s.existing_owner);
  const [ownerRole, setOwnerRole] = useState<RoundRobinOwnerRole>(s.owner_role);
  const rulesDirty =
    mode !== s.mode || maxLead !== s.max_lead || period !== s.period || onReschedule !== s.on_reschedule || existingOwner !== s.existing_owner || ownerRole !== s.owner_role;

  function flash(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  }

  /** Un cambio de un participante: se ve al instante y, si el servidor lo rechaza, vuelve atrás. */
  function changeParticipant(
    userId: string,
    action: "update" | "pause" | "resume" | "move" | "remove",
    optimistic: (list: RoundRobinPanelParticipant[]) => RoundRobinPanelParticipant[],
    extra: { priority?: number; maxPerDay?: number | null; maxPerWeek?: number | null; index?: number; confirm?: boolean } = {},
  ) {
    const before = participants;
    setParticipants(optimistic(before));
    setError(null);
    void queue.current
      .enqueue(() => saveRoundRobinParticipant({ eventId, userId, action, ...extra }))
      .then((r) => {
        if (!r.ok) {
          setParticipants(before);
          if (r.needsConfirmation && action === "remove") setConfirmRemove({ userId, message: r.error });
          else setError(r.error);
          return;
        }
        flash("Guardado");
        router.refresh();
      })
      .catch(() => {
        setParticipants(before);
        setError("No se pudo guardar. Probá de nuevo.");
      });
  }

  function add() {
    if (!adding) return;
    const userId = adding;
    setAdding("");
    setError(null);
    void queue.current.enqueue(() => saveRoundRobinParticipant({ eventId, userId, action: "add" })).then((r) => {
      if (!r.ok) setError(r.error);
      else {
        flash("Persona sumada");
        router.refresh();
      }
    });
  }

  function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= participants.length) return;
    const p = participants[index];
    changeParticipant(
      p.userId,
      "move",
      (list) => {
        const next = [...list];
        next.splice(index, 1);
        next.splice(target, 0, p);
        return next;
      },
      { index: target },
    );
  }

  function saveRules() {
    setError(null);
    startSaving(async () => {
      const r = await saveRoundRobinSettings({ eventId, mode, maxLead, period, onReschedule, existingOwner, ownerRole });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      flash("Reglas guardadas");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {toast && <Notice tone="success">{toast}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      <section aria-labelledby="rr-next" className="rounded-xl border border-primary-edge bg-primary/5 p-5">
        <h2 id="rr-next" className="text-sm font-semibold">Próxima reserva</h2>
        {"none" in panel.next ? (
          <p className="mt-1 text-sm text-muted-foreground">{panel.next.none}</p>
        ) : (
          <p className="mt-1 text-sm">
            Si alguien reserva ahora el primer horario libre ({formatDateTime(panel.next.startUtc, timezone)}), le toca a{" "}
            <span className="font-semibold">{panel.next.name}</span>. {panel.next.reason}.
          </p>
        )}
      </section>

      <section className="space-y-4 rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold">Participantes</h2>
          <p className="text-xs text-muted-foreground">
            Reuniones contadas: {PERIOD_LABEL[s.period].toLowerCase()}. Prioridad 1 es la más alta.
          </p>
        </div>

        {participants.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no hay nadie en el reparto. Sumá a las personas que van a recibir reuniones.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {participants.map((p, i) => (
              <li key={p.userId} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <PersonAvatar userId={p.userId} name={p.name} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{p.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.bonus > 0 ? (
                        <Tip content={`${p.real} reales + ${p.bonus} de punto de partida`}>
                          <span className="underline decoration-dotted">{p.count} reuniones</span>
                        </Tip>
                      ) : (
                        <span>{p.count === 1 ? "1 reunión" : `${p.count} reuniones`}</span>
                      )}
                      {" · "}
                      {p.lastAt ? `última ${formatRelative(p.lastAt, timezone)}` : "todavía ninguna"}
                    </p>
                    {p.issueText && p.active && <p className="text-xs text-amber-700 dark:text-amber-300">{p.issueText}</p>}
                  </div>
                </div>

                <label className="flex items-center gap-1 text-xs text-muted-foreground">
                  Prioridad
                  <select
                    aria-label={`Prioridad de ${p.name}`}
                    value={p.priority}
                    disabled={readOnly}
                    onChange={(e) => {
                      const priority = Number(e.target.value);
                      changeParticipant(p.userId, "update", (list) => list.map((x) => (x.userId === p.userId ? { ...x, priority } : x)), { priority });
                    }}
                    className={selectClass}
                  >
                    {Array.from({ length: PRIORITY_MAX - PRIORITY_MIN + 1 }, (_, k) => PRIORITY_MIN + k).map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </label>

                <CapInput
                  label="Tope/día"
                  name={p.name}
                  value={p.maxPerDay}
                  max={100}
                  disabled={readOnly}
                  onCommit={(maxPerDay) => changeParticipant(p.userId, "update", (list) => list.map((x) => (x.userId === p.userId ? { ...x, maxPerDay } : x)), { maxPerDay })}
                />
                <CapInput
                  label="Tope/semana"
                  name={p.name}
                  value={p.maxPerWeek}
                  max={500}
                  disabled={readOnly}
                  onCommit={(maxPerWeek) => changeParticipant(p.userId, "update", (list) => list.map((x) => (x.userId === p.userId ? { ...x, maxPerWeek } : x)), { maxPerWeek })}
                />

                <label className="flex items-center gap-2 text-xs">
                  <Switch
                    checked={p.active}
                    disabled={readOnly}
                    label={p.active ? `Pausar a ${p.name}` : `Reactivar a ${p.name}`}
                    size="sm"
                    onChange={(on) => changeParticipant(p.userId, on ? "resume" : "pause", (list) => list.map((x) => (x.userId === p.userId ? { ...x, active: on } : x)))}
                  />
                  {p.active ? "Activo" : "Pausado"}
                </label>

                {!readOnly && (
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Subir a ${p.name} en la lista`} className="rounded p-1 text-muted-foreground hover:bg-muted disabled:opacity-30">
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === participants.length - 1} aria-label={`Bajar a ${p.name} en la lista`} className="rounded p-1 text-muted-foreground hover:bg-muted disabled:opacity-30">
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <PortalMenu
                      label={`Más opciones de ${p.name}`}
                      align="end"
                      width={200}
                      triggerClassName="rounded p-1 text-muted-foreground hover:bg-muted"
                      trigger={<MoreHorizontal className="h-4 w-4" />}
                    >
                      <PortalMenuItem onSelect={() => changeParticipant(p.userId, "remove", (list) => list.filter((x) => x.userId !== p.userId))}>
                        Quitar del evento
                      </PortalMenuItem>
                    </PortalMenu>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Persona para sumar" value={adding} onChange={(e) => setAdding(e.target.value)} className={selectClass}>
              <option value="">Elegí a alguien del equipo…</option>
              {panel.addable.map((m) => (
                <option key={m.userId} value={m.userId}>{m.name}</option>
              ))}
            </select>
            <button type="button" onClick={add} disabled={!adding} className="h-9 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted disabled:opacity-50">
              Agregar persona
            </button>
            {panel.addable.length === 0 && <p className="text-xs text-muted-foreground">Solo se puede sumar a quien tiene agenda propia en el negocio.</p>}
          </div>
        )}
        <p className="flex items-start gap-1 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          Quien se suma o vuelve de una pausa arranca con el número de quien menos tiene, así no se lleva todas las reservas siguientes.
        </p>
      </section>

      <section className="space-y-4 rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">Reglas</h2>
        <div className="grid gap-4 md:grid-cols-[200px_1fr] md:items-start">
          <span className="text-sm text-muted-foreground">Cómo se reparte</span>
          <div className="space-y-2">
            <div role="radiogroup" aria-label="Cómo se reparte" className="flex flex-wrap gap-2">
              {ROUND_ROBIN_MODES.map((m) => (
                <button key={m} type="button" role="radio" aria-checked={mode === m} disabled={readOnly} onClick={() => setMode(m)} className={pill(mode === m)}>
                  {MODE_LABEL[m]}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{MODE_HELP[mode]}</p>
          </div>

          {mode === "equal" && (
            <>
              <label htmlFor="rr-lead" className="text-sm text-muted-foreground">Ventaja máxima</label>
              <div className="space-y-1">
                <input
                  id="rr-lead"
                  type="number"
                  min={MAX_LEAD_MIN}
                  max={MAX_LEAD_MAX}
                  value={maxLead}
                  disabled={readOnly}
                  onChange={(e) => setMaxLead(Number(e.target.value))}
                  className="h-9 w-24 rounded-lg border border-input bg-background px-2 text-sm"
                />
                <p className="text-xs text-muted-foreground">Nadie puede llevar más reuniones que esta diferencia sobre quien menos tiene (entre quienes tienen horarios en la semana).</p>
              </div>
            </>
          )}

          <label htmlFor="rr-period" className="text-sm text-muted-foreground">Contar las reuniones de</label>
          <select id="rr-period" value={period} disabled={readOnly} onChange={(e) => setPeriod(e.target.value as RoundRobinPeriod)} className={selectClass}>
            {ROUND_ROBIN_PERIODS.map((p) => (
              <option key={p} value={p}>{PERIOD_LABEL[p]}</option>
            ))}
          </select>

          <label htmlFor="rr-resched" className="text-sm text-muted-foreground">Si el lead reagenda</label>
          <select id="rr-resched" value={onReschedule} disabled={readOnly} onChange={(e) => setOnReschedule(e.target.value as RoundRobinOnReschedule)} className={selectClass}>
            {ROUND_ROBIN_ON_RESCHEDULE.map((o) => (
              <option key={o} value={o}>{ON_RESCHEDULE_LABEL[o]}</option>
            ))}
          </select>

          <label htmlFor="rr-owner" className="text-sm text-muted-foreground">Si el contacto ya tiene responsable</label>
          <div className="flex flex-wrap gap-2">
            <select id="rr-owner" value={existingOwner} disabled={readOnly} onChange={(e) => setExistingOwner(e.target.value as RoundRobinExistingOwner)} className={selectClass}>
              {ROUND_ROBIN_EXISTING_OWNER.map((o) => (
                <option key={o} value={o}>{EXISTING_OWNER_LABEL[o]}</option>
              ))}
            </select>
            {existingOwner !== "ignore" && (
              <select aria-label="Quién es el responsable" value={ownerRole} disabled={readOnly} onChange={(e) => setOwnerRole(e.target.value as RoundRobinOwnerRole)} className={selectClass}>
                {ROUND_ROBIN_OWNER_ROLES.map((o) => (
                  <option key={o} value={o}>{OWNER_ROLE_LABEL[o]}</option>
                ))}
              </select>
            )}
          </div>
        </div>
        {!readOnly && (
          <div className="flex justify-end">
            <button type="button" onClick={saveRules} disabled={!rulesDirty || saving} className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50">
              {saving ? "Guardando…" : "Guardar reglas"}
            </button>
          </div>
        )}
      </section>

      <a href={`/dashboard/agenda?evento=${eventId}`} className="inline-block text-sm text-primary-ink underline">
        Ver las reuniones de este evento
      </a>

      <ConfirmDialog
        open={!!confirmRemove}
        title="Quitar del evento"
        message={confirmRemove?.message ?? ""}
        confirmLabel="Quitar"
        cancelLabel="Cancelar"
        destructive
        onCancel={() => setConfirmRemove(null)}
        onConfirm={() => {
          const target = confirmRemove;
          setConfirmRemove(null);
          if (target) changeParticipant(target.userId, "remove", (list) => list.filter((x) => x.userId !== target.userId), { confirm: true });
        }}
      />
    </div>
  );
}

/** Un tope propio: vacío = el del evento. Se guarda al salir del campo. */
function CapInput({ label, name, value, max, disabled, onCommit }: { label: string; name: string; value: number | null; max: number; disabled: boolean; onCommit: (v: number | null) => void }) {
  const [text, setText] = useState(value === null ? "" : String(value));
  return (
    <label className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <input
        type="number"
        min={1}
        max={max}
        value={text}
        disabled={disabled}
        placeholder="—"
        aria-label={`${label} de ${name}`}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          const next = text.trim() === "" ? null : Number(text);
          if (next === value) return;
          if (next !== null && (!Number.isInteger(next) || next < 1 || next > max)) {
            setText(value === null ? "" : String(value));
            return;
          }
          onCommit(next);
        }}
        className="h-9 w-16 rounded-lg border border-input bg-background px-2 text-sm"
      />
    </label>
  );
}
