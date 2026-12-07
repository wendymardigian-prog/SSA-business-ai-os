"use client";

/**
 * Agendar a mano en UN paso (octubre 2026), como en Google Calendar: titulo,
 * invitado, dia, hora, duracion y notas.
 *
 *  - El titulo se escribe, o se elige un evento de la lista (activos arriba,
 *    inactivos abajo). Con un evento, la duracion y el anfitrion salen de el.
 *  - El invitado es un contacto que ya existe (se busca escribiendo) o uno
 *    nuevo con nombre y email.
 *  - El horario es libre: no se limita a los turnos del evento. Si el
 *    anfitrion ya tiene otra reunion a esa hora, el servidor avisa y no la crea.
 *  - La ubicacion es un texto libre o un Google Meet. El boton de Meet aparece
 *    solo si quien atiende puede crearlo (`meetAvailableFor`, calculado en el
 *    servidor); el servidor lo vuelve a comprobar al agendar.
 *  - El dia y la hora se escriben en la zona de quien agenda. La zona del invitado
 *    es otra cosa: es en la que le llegan los emails, y por eso se ve y se elige
 *    aca, con la hora que va a leer esa persona.
 *
 * Las reglas (que falta, que es valido) son las de `planManualBooking`, las
 * mismas que repite el servidor.
 */

import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Check, Loader2, UserPlus, Video, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { bookManuallyQuick, slotsForManualBooking } from "@/lib/actions/scheduling/bookings";
import { FREE_SLOTS_DAYS, firstFreeSlots, freeSlotLabel, slotToWallClock } from "@/lib/scheduling/booking/free-slots";
import { initialInviteeTimezone, MANUAL_DURATIONS, MANUAL_LOCATION_MAX, planManualBooking, type ManualBookingField } from "@/lib/scheduling/booking/manual-input";
import { confirmationSettingsPath, guestNotice, hasActiveConfirmation } from "@/lib/scheduling/booking/guest-notice";
import type { BookingTriggerConfig } from "@/lib/scheduling/automation/triggers";
import { formatDateTimeWithZone, gmtOffsetLabel, timezoneCityLabel } from "@/lib/scheduling/booker/format";
import { dateInTz, minutesOfDayInTz, minutesToWallTime, wallClockToUtc } from "@/lib/scheduling/time/tz";
import { TimezoneSelect } from "@/components/ui/timezone-select";
import { PhoneInput } from "@/components/ui/phone-input";
import { NextSlotsOffer } from "@/components/scheduling/booker/next-slots-offer";

export interface ManualEventOption {
  id: string;
  title: string;
  durationMinutes: number;
  categoryLabel: string;
  hostName: string;
  hostUserId: string;
  categoryId: string | null;
  status: "active" | "hidden" | "inactive";
  color: string | null;
  /** La ubicacion del evento: el valor inicial del campo (se puede cambiar). */
  locationType: "google_meet" | "manual";
  locationText: string | null;
  /** Si quien atiende el evento puede crear un Google Meet. */
  meetAvailable: boolean;
  /** Evento rotatorio (00557): la persona sale del reparto; con permiso se elige a mano. */
  roundRobin?: boolean;
  participants?: Array<{ userId: string; label: string }>;
}

export interface ManualContactOption {
  id: string;
  name: string;
  detail: string;
  timezone: string | null;
  email: string | null;
  phone: string | null;
}

const inputClass =
  "h-9 w-full rounded-lg border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring aria-[invalid=true]:border-red-500/60";
const labelClass = "mb-1 block text-xs font-medium text-muted-foreground";

/** La proxima media hora redonda, en la zona de quien agenda. */
function nextHalfHour(timezone: string): { date: string; time: string } {
  const now = new Date();
  const minutes = minutesOfDayInTz(now, timezone);
  const next = Math.ceil((minutes + 1) / 30) * 30;
  if (next >= 24 * 60) {
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    return { date: dateInTz(tomorrow, timezone), time: "09:00" };
  }
  return { date: dateInTz(now, timezone), time: minutesToWallTime(next) };
}

export function BookManualDialog({
  events,
  timezone,
  onClose,
  onCreated,
  searchContacts,
  hosts,
  currentUserId,
  areas,
  confirmationConfigs = [],
  presetContact,
  initialSlot = null,
}: {
  events: ManualEventOption[];
  timezone: string;
  /** Se conserva por compatibilidad con quien lo monta (el modal usa la hora de 24 h del navegador). */
  timeFormat?: "12h" | "24h";
  onClose: () => void;
  /** Despues de agendar: abre la reunion nueva (ahi se ve el link de Meet cuando llega). */
  onCreated?: (bookingId: string) => void;
  searchContacts: (term: string) => Promise<ManualContactOption[]>;
  /** Quienes pueden atender una reunion sin evento. */
  hosts: Array<{ userId: string; label: string; meetAvailable: boolean }>;
  currentUserId: string;
  /** Las areas de la agenda (sin evento, la reunion va a una; por defecto "Otros"). */
  areas: Array<{ id: string; name: string; isDefault: boolean }>;
  /** Los flujos de "Se agendó una reunión" prendidos: dicen si sale el email de confirmación. */
  confirmationConfigs?: BookingTriggerConfig[];
  /**
   * El invitado ya elegido y FIJO (sin «Cambiar»): desde la ficha del cliente o del servicio («Agendar llamada»).
   * Sin la prop, el modal es el de siempre.
   */
  presetContact?: ManualContactOption;
  /** el horario arrastrado en el calendario (día, hora de pared y duración). */
  /** El horario arrastrado en el calendario; en la vista de equipo, también quién atiende (la columna). */
  initialSlot?: { date: string; time: string; durationMinutes: number; hostUserId?: string | null } | null;
}) {
  const router = useRouter();
  const titleId = useId();
  const initial = useMemo(() => (initialSlot ? { date: initialSlot.date, time: initialSlot.time } : nextHalfHour(timezone)), [initialSlot, timezone]);

  const [title, setTitle] = useState("");
  const [eventId, setEventId] = useState<string | null>(null);
  const [eventListOpen, setEventListOpen] = useState(false);

  const [guestTerm, setGuestTerm] = useState("");
  const [guestResults, setGuestResults] = useState<ManualContactOption[]>([]);
  const [contact, setContact] = useState<ManualContactOption | null>(presetContact ?? null);
  const [newGuest, setNewGuest] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [duration, setDuration] = useState(initialSlot?.durationMinutes ?? 30);
  const startHost = initialSlot?.hostUserId && hosts.some((h) => h.userId === initialSlot.hostUserId) ? initialSlot.hostUserId : currentUserId;
  const [hostUserId, setHostUserId] = useState(startHost);
  // Evento rotatorio: "" = decide el reparto; si no, la persona elegida a mano (RR-10).
  const [roundRobinHost, setRoundRobinHost] = useState("");
  const [categoryId, setCategoryId] = useState(areas.find((a) => a.isDefault)?.id ?? areas[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  // null = sin tocar: la zona sale del contacto o de su telefono, y sigue a lo que se cargue.
  const [chosenInviteeTz, setChosenInviteeTz] = useState<string | null>(null);
  // Sin evento, Meet arranca prendido si quien atiende puede crearlo (lo que pasaba siempre).
  const [meetOn, setMeetOn] = useState(() => hosts.find((h) => h.userId === startHost)?.meetAvailable ?? false);
  const [locationText, setLocationText] = useState("");

  const [error, setError] = useState<{ field: ManualBookingField | null; message: string } | null>(null);
  // si el horario chocó con otra reunión, los huecos libres siguientes de quien atiende (UTC).
  const [alternatives, setAlternatives] = useState<string[]>([]);
  // Los próximos horarios libres del evento elegido (la misma búsqueda que la página pública). `null` = buscando o sin
  // evento; una lista vacía = no hay o no se pudieron leer (se escribe día y hora a mano, como siempre).
  const [freeSlots, setFreeSlots] = useState<{ eventId: string; slots: string[] } | null>(null);
  const [pending, start] = useTransition();
  const titleRef = useRef<HTMLInputElement>(null);

  const event = events.find((e) => e.id === eventId) ?? null;
  const host = hosts.find((h) => h.userId === hostUserId) ?? null;
  const meetAvailable = event ? event.meetAvailable : (host?.meetAvailable ?? false);
  const meet = meetOn && meetAvailable;
  const noMeetText = event
    ? `${event.hostName} no tiene Google Calendar conectado: no se puede crear un Meet.`
    : hostUserId === currentUserId
      ? "No tenés Google Calendar conectado: no se puede crear un Meet."
      : `${host?.label ?? "Esa persona"} no tiene Google Calendar conectado: no se puede crear un Meet.`;

  const inferredTz = initialInviteeTimezone({
    contactTimezone: contact?.timezone,
    phone: contact ? contact.phone : phone,
    viewerTimezone: timezone,
  });
  const inviteeTimezone = chosenInviteeTz ?? inferredTz.timezone;
  const inviteeHint = chosenInviteeTz
    ? "La elegiste vos: queda guardada en el contacto."
    : inferredTz.source === "contact"
      ? "Es la que tiene guardada en su ficha."
      : inferredTz.source === "phone"
        ? "La deduje del código de país de su teléfono."
        : "No tengo datos de su zona: usé la tuya. Cambiala si está en otro país.";
  const inviteeSees = useMemo(() => {
    try {
      return formatDateTimeWithZone(wallClockToUtc(date, time, timezone), inviteeTimezone);
    } catch {
      return null;
    }
  }, [date, time, timezone, inviteeTimezone]);

  const hasGuest = Boolean(contact) || newGuest;
  const notice = guestNotice({
    googleAvailable: meetAvailable,
    confirmationOn: hasActiveConfirmation(confirmationConfigs, {
      eventTypeId: eventId,
      hostUserId: event ? event.hostUserId : hostUserId,
      categoryId: event ? event.categoryId : categoryId || null,
    }),
    // Con un invitado nuevo el email es obligatorio: lo exige el formulario.
    hasEmail: contact ? Boolean(contact.email) : true,
  });

  useEffect(() => {
    titleRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Los contactos se buscan mientras se escribe, con una pausa para no disparar una consulta por tecla.
  useEffect(() => {
    if (contact || newGuest || !guestTerm.trim()) return;
    let alive = true;
    const id = setTimeout(async () => {
      const found = await searchContacts(guestTerm);
      if (alive) setGuestResults(found);
    }, 250);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [contact, guestTerm, newGuest, searchContacts]);

  // Con un evento elegido se piden sus próximos horarios libres (de quien lo atiende). Nunca frena el formulario.
  useEffect(() => {
    if (!eventId) return;
    let alive = true;
    const from = new Date();
    const to = new Date(from.getTime() + FREE_SLOTS_DAYS * 86_400_000);
    slotsForManualBooking({ eventTypeId: eventId, from: from.toISOString(), to: to.toISOString(), timezone, ignoreMinimumNotice: true })
      .then((byDay) => alive && setFreeSlots({ eventId, slots: firstFreeSlots(byDay, new Date().toISOString()) }))
      .catch(() => alive && setFreeSlots({ eventId, slots: [] }));
    return () => {
      alive = false;
    };
  }, [eventId, timezone]);
  const shownSlots = eventId && freeSlots?.eventId === eventId ? freeSlots.slots : null;
  const pickedSlot = shownSlots?.find((s) => {
    const w = slotToWallClock(s, timezone);
    return w.date === date && w.time === time;
  });

  // Los eventos que coinciden con lo escrito: activos (y ocultos) arriba, inactivos abajo.
  const needle = title.trim().toLowerCase();
  const matching = events.filter((e) => !needle || e.title.toLowerCase().includes(needle) || e.id === eventId);
  const activeEvents = matching.filter((e) => e.status !== "inactive");
  const inactiveEvents = matching.filter((e) => e.status === "inactive");

  function chooseEvent(e: ManualEventOption) {
    setEventId(e.id);
    setTitle(e.title);
    setDuration(e.durationMinutes);
    setMeetOn(e.locationType === "google_meet" && e.meetAvailable);
    setLocationText(e.locationType === "manual" ? (e.locationText ?? "") : "");
    setEventListOpen(false);
    setError(null);
  }

  function startNewGuest() {
    const term = guestTerm.trim();
    setNewGuest(true);
    if (term.includes("@")) setEmail(term);
    else setName(term);
    setGuestResults([]);
  }

  function submit() {
    const input = {
      eventTypeId: eventId,
      title,
      hostUserId: eventId ? null : hostUserId,
      roundRobinHostUserId: event?.roundRobin && roundRobinHost ? roundRobinHost : null,
      categoryId: eventId ? null : categoryId,
      date,
      time,
      durationMinutes: duration,
      timezone,
      inviteeTimezone,
      inviteeTimezoneChosen: chosenInviteeTz !== null,
      contactId: contact?.id ?? null,
      name: contact ? "" : name,
      email: contact ? "" : email,
      phone: contact ? "" : phone,
      notes,
      location: meet ? ({ kind: "google_meet" } as const) : ({ kind: "text", text: locationText } as const),
    };
    if (!contact && !newGuest) {
      setError({ field: "contact", message: "Elegí un contacto o agregá un invitado nuevo." });
      return;
    }
    const checked = planManualBooking(input);
    if (!checked.ok) {
      setError({ field: checked.field, message: checked.error });
      return;
    }
    setError(null);
    setAlternatives([]);
    start(async () => {
      const result = await bookManuallyQuick(input);
      if (!result.ok) {
        setError({ field: null, message: result.error });
        setAlternatives(result.alternatives ?? []);
        return;
      }
      if (onCreated) onCreated(result.data.bookingId);
      else router.refresh();
      onClose();
    });
  }

  const invalid = (field: ManualBookingField) => (error?.field === field ? true : undefined);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-border bg-background shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <h2 id={titleId} className="flex items-center gap-2 text-base font-semibold">
            <CalendarClock className="h-4 w-4 text-muted-foreground" aria-hidden />
            Agendar una reunión
          </h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {/* Titulo o evento */}
          <div className="relative">
            <label htmlFor={`${titleId}-title`} className={labelClass}>
              Título o evento
            </label>
            <input
              id={`${titleId}-title`}
              ref={titleRef}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setEventListOpen(true);
              }}
              // La lista se abre al tocar el campo, al escribir o con la flecha abajo; no al abrir el
              // modal (el foco arranca aca y la lista tapaba el campo del invitado).
              onClick={() => setEventListOpen(true)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") setEventListOpen(true);
                else if (e.key === "Escape" && eventListOpen) {
                  e.stopPropagation();
                  setEventListOpen(false);
                }
              }}
              onBlur={() => setTimeout(() => setEventListOpen(false), 150)}
              placeholder="Ej: Llamada con Ana, o elegí un evento"
              autoComplete="off"
              aria-invalid={invalid("title")}
              className={cn(inputClass, "h-10 text-base font-medium")}
            />
            {eventListOpen && events.length > 0 && (activeEvents.length > 0 || inactiveEvents.length > 0) && (
              <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-64 overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-lg">
                {[
                  { label: "Eventos activos", items: activeEvents },
                  { label: "Eventos inactivos", items: inactiveEvents },
                ].map(
                  (group) =>
                    group.items.length > 0 && (
                      <div key={group.label}>
                        <p className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{group.label}</p>
                        {group.items.map((e) => (
                          <button
                            key={e.id}
                            type="button"
                            onMouseDown={(ev) => ev.preventDefault()}
                            onClick={() => chooseEvent(e)}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-accent"
                          >
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: e.color ?? "var(--disabled-foreground)" }} aria-hidden />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium">{e.title}</span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {e.durationMinutes} min · {e.hostName} · {e.categoryLabel}
                                {e.status === "hidden" ? " · oculto" : ""}
                              </span>
                            </span>
                            {e.id === eventId && <Check className="h-4 w-4 text-primary-ink" aria-hidden />}
                          </button>
                        ))}
                      </div>
                    ),
                )}
              </div>
            )}
            {event ? (
              <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                <span>
                  Evento: <span className="font-medium text-foreground">{event.title}</span> · {event.roundRobin ? "se reparte entre el equipo" : `atiende ${event.hostName}`}
                  {event.status === "inactive" ? " · inactivo" : ""}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEventId(null);
                    setMeetOn(host?.meetAvailable ?? false);
                    setLocationText("");
                  }}
                  className="font-medium text-primary-ink hover:underline"
                >
                  Quitar el evento
                </button>
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-muted-foreground">
                {events.length > 0 ? "Escribí un título libre o elegí uno de tus eventos." : "Escribí un título para la reunión."}
              </p>
            )}
          </div>

          {/* Invitado */}
          <div className="relative">
            <span className={labelClass}>Invitado</span>
            {contact ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{contact.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{contact.detail}</span>
                </span>
                {!presetContact && (
                  <button
                    type="button"
                    onClick={() => {
                      setContact(null);
                      setGuestTerm("");
                      setChosenInviteeTz(null);
                    }}
                    className="shrink-0 text-xs font-medium text-primary-ink hover:underline"
                  >
                    Cambiar
                  </button>
                )}
              </div>
            ) : newGuest ? (
              <div className="space-y-2 rounded-lg border border-border p-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`${titleId}-name`} className={labelClass}>
                      Nombre
                    </label>
                    <input id={`${titleId}-name`} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={invalid("name")} className={inputClass} />
                  </div>
                  <div>
                    <label htmlFor={`${titleId}-email`} className={labelClass}>
                      Email
                    </label>
                    <input
                      id={`${titleId}-email`}
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      aria-invalid={invalid("email")}
                      className={inputClass}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor={`${titleId}-phone`} className={labelClass}>
                    Teléfono (opcional)
                  </label>
                  <PhoneInput id={`${titleId}-phone`} label="Teléfono" value={phone} onChange={setPhone} />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNewGuest(false);
                    setName("");
                    setEmail("");
                    setPhone("");
                    setChosenInviteeTz(null);
                  }}
                  className="text-xs font-medium text-primary-ink hover:underline"
                >
                  Buscar un contacto que ya existe
                </button>
              </div>
            ) : (
              <>
                <input
                  value={guestTerm}
                  onChange={(e) => setGuestTerm(e.target.value)}
                  placeholder="Buscá por nombre, email o teléfono"
                  autoComplete="off"
                  aria-label="Buscar el invitado"
                  aria-invalid={invalid("contact")}
                  className={inputClass}
                />
                {guestTerm.trim() && (
                  <div className="mt-1 max-h-56 overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-sm">
                    {guestResults.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setContact(c);
                          setGuestResults([]);
                          setError(null);
                        }}
                        className="block w-full rounded-lg px-2.5 py-2 text-left hover:bg-accent"
                      >
                        <span className="block truncate text-sm font-medium">{c.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{c.detail}</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={startNewGuest}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-medium text-primary-ink hover:bg-accent"
                    >
                      <UserPlus className="h-4 w-4" aria-hidden />
                      Agregar «{guestTerm.trim()}» como invitado nuevo
                    </button>
                  </div>
                )}
                {!guestTerm.trim() && (
                  <button type="button" onClick={startNewGuest} className="mt-1.5 text-xs font-medium text-primary-ink hover:underline">
                    O cargá un invitado nuevo
                  </button>
                )}
              </>
            )}
          </div>

          {/* Cuando */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div>
              <label htmlFor={`${titleId}-date`} className={labelClass}>
                Día
              </label>
              <input id={`${titleId}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={invalid("date")} className={inputClass} />
            </div>
            <div>
              <label htmlFor={`${titleId}-time`} className={labelClass}>
                Hora
              </label>
              <input
                id={`${titleId}-time`}
                type="time"
                step={300}
                value={time}
                onChange={(e) => setTime(e.target.value)}
                aria-invalid={invalid("time")}
                className={inputClass}
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label htmlFor={`${titleId}-duration`} className={labelClass}>
                Duración
              </label>
              <select
                id={`${titleId}-duration`}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                aria-invalid={invalid("duration")}
                className={inputClass}
              >
                {[...new Set([...MANUAL_DURATIONS, duration])]
                  .sort((a, b) => a - b)
                  .map((d) => (
                    <option key={d} value={d}>
                      {d < 60 ? `${d} min` : d % 60 === 0 ? `${d / 60} h` : `${Math.floor(d / 60)} h ${d % 60} min`}
                    </option>
                  ))}
              </select>
            </div>
          </div>
          <p className="-mt-2 text-[11px] text-muted-foreground">
            Tu hora: {timezoneCityLabel(timezone)} ({gmtOffsetLabel(new Date(), timezone)}). Podés elegir cualquier horario.
          </p>

          {/* Con un evento: sus próximos horarios libres (elegir uno completa día y hora) */}
          {event && (
            <div role="group" aria-label="Próximos horarios libres" className="-mt-1">
              <p className="mb-1.5 text-xs font-medium">
                Próximos horarios libres{event.hostName && !event.roundRobin ? ` de ${event.hostName}` : ""}
              </p>
              {shownSlots === null ? (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Buscando horarios…
                </p>
              ) : shownSlots.length === 0 ? (
                <p className="text-xs text-muted-foreground">No encontré horarios libres en las próximas dos semanas. Escribí el día y la hora.</p>
              ) : (
                <ul className="flex flex-wrap gap-1.5">
                  {shownSlots.map((s) => {
                    const on = s === pickedSlot;
                    return (
                      <li key={s}>
                        <button
                          type="button"
                          aria-pressed={on}
                          disabled={pending}
                          onClick={() => {
                            const w = slotToWallClock(s, timezone);
                            setDate(w.date);
                            setTime(w.time);
                            setError(null);
                          }}
                          className={cn(
                            "min-h-10 rounded-md border px-2.5 text-xs md:min-h-8",
                            on ? "border-primary-edge bg-primary/10 font-medium text-primary-ink" : "border-border hover:bg-accent",
                          )}
                        >
                          {freeSlotLabel(s, timezone)}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* La zona del invitado: en la que le llegan los emails */}
          <div>
            <label htmlFor={`${titleId}-invitee-tz`} className={labelClass}>
              Zona del invitado
            </label>
            <TimezoneSelect
              id={`${titleId}-invitee-tz`}
              value={inviteeTimezone}
              onChange={setChosenInviteeTz}
              className={inputClass}
              ariaLabel="Zona horaria del invitado"
            />
            {inviteeSees && (
              <p className="mt-1.5 text-xs font-medium text-foreground">
                Va a ver: {inviteeSees}
              </p>
            )}
            <p className="mt-0.5 text-xs text-muted-foreground">{inviteeHint}</p>
          </div>

          {/* Evento rotatorio: decide el reparto o se elige a mano (RR-10) */}
          {event?.roundRobin && (event.participants?.length ?? 0) > 0 && (
            <div>
              <label htmlFor={`${titleId}-rr-host`} className={labelClass}>
                Atiende
              </label>
              <select id={`${titleId}-rr-host`} value={roundRobinHost} onChange={(e) => setRoundRobinHost(e.target.value)} className={inputClass}>
                <option value="">Le toca a quien diga el reparto</option>
                {(event.participants ?? []).map((p) => (
                  <option key={p.userId} value={p.userId}>
                    {p.userId === currentUserId ? `${p.label} (vos)` : p.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Sin evento: quien atiende y el area */}
          {!event && (
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label htmlFor={`${titleId}-host`} className={labelClass}>
                  Atiende
                </label>
                <select
                  id={`${titleId}-host`}
                  value={hostUserId}
                  onChange={(e) => {
                    const next = hosts.find((h) => h.userId === e.target.value);
                    setHostUserId(e.target.value);
                    // Si la persona nueva puede crear un Meet y no hay nada escrito, Meet; si no puede, se apaga.
                    setMeetOn(next?.meetAvailable ? meetOn || !locationText.trim() : false);
                  }}
                  className={inputClass}
                >
                  {hosts.map((h) => (
                    <option key={h.userId} value={h.userId}>
                      {h.userId === currentUserId ? `${h.label} (vos)` : h.label}
                    </option>
                  ))}
                </select>
              </div>
              {areas.length > 0 && (
                <div>
                  <label htmlFor={`${titleId}-area`} className={labelClass}>
                    Área
                  </label>
                  <select id={`${titleId}-area`} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
                    {areas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Ubicacion: texto libre o Google Meet */}
          <div>
            <label htmlFor={`${titleId}-location`} className={labelClass}>
              Ubicación
            </label>
            <div className="flex gap-2">
              {meet ? (
                <div className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 text-sm">
                  <Video className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="truncate">Se crea un link de Google Meet al agendar</span>
                </div>
              ) : (
                <input
                  id={`${titleId}-location`}
                  value={locationText}
                  onChange={(e) => setLocationText(e.target.value)}
                  maxLength={MANUAL_LOCATION_MAX}
                  placeholder="Oficina, dirección o un link (opcional)"
                  autoComplete="off"
                  aria-invalid={invalid("location")}
                  className={cn(inputClass, "min-w-0 flex-1")}
                />
              )}
              {meetAvailable && (
                <button
                  type="button"
                  aria-pressed={meet}
                  onClick={() => setMeetOn(!meet)}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium",
                    meet ? "border-primary-edge bg-primary/10 text-primary-ink" : "border-input text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  <Video className="h-4 w-4" aria-hidden />
                  Google Meet
                </button>
              )}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {meet
                ? "Google lo agrega a la invitación y el link queda en la reunión."
                : meetAvailable
                  ? "Escribí dónde es, o usá Google Meet. Si lo dejás vacío, queda «A confirmar»."
                  : noMeetText}
            </p>
          </div>

          {/* Notas */}
          <div>
            <label htmlFor={`${titleId}-notes`} className={labelClass}>
              Notas (opcional, no las ve el invitado)
            </label>
            <textarea
              id={`${titleId}-notes`}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              aria-invalid={invalid("notes")}
              className={cn(inputClass, "h-auto py-2")}
            />
          </div>

          {/* Que le llega: la respuesta a "¿se entera?" antes de agendar */}
          {hasGuest && (
            <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              <p>{notice.summary}</p>
              {notice.email === "off" && (
                <p className="mt-1">
                  El email de confirmación está apagado.{" "}
                  <a href={confirmationSettingsPath(eventId)} target="_blank" rel="noreferrer" className="font-medium text-primary-ink hover:underline">
                    Configurarlo
                  </a>
                </p>
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
              {error.message}
            </p>
          )}
          <NextSlotsOffer
            alternatives={alternatives}
            durationMinutes={duration}
            timezone={timezone}
            timeFormat="24h"
            disabled={pending}
            onPick={(slot) => {
              // Solo cambia el día y la hora del formulario: se agenda con «Agendar», como siempre.
              setDate(dateInTz(new Date(slot.startUtc), timezone));
              setTime(minutesToWallTime(minutesOfDayInTz(new Date(slot.startUtc), timezone)));
              setAlternatives([]);
              setError(null);
            }}
          />
          {/* Enter en cualquier campo agenda. */}
          <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
        </form>

        <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3">
          <button type="button" onClick={onClose} className="h-9 rounded-lg px-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground">
            Cancelar
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={pending}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Agendar
          </button>
        </div>
      </div>
    </div>
  );
}
