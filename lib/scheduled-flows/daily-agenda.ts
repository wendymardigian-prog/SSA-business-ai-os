/**
 * «Agenda del día de cada persona» (`daily_agenda`): una automatización que corre a una hora, todos los días o ciertos
 * días de la semana, UNA VEZ POR CADA PERSONA DEL EQUIPO que tiene reuniones ese día (sujeto `member`). Sirve para
 * mandarle a cada closer su agenda por WhatsApp. Las reglas son PURAS y sirven en el navegador: las usan el panel del
 * lienzo, la validación al publicar y el trabajo de la cola que la corre.
 *
 *   - Reusa la maquinaria de «En una fecha y hora» (`schedule.ts`): la misma cola, el mismo trabajo, la misma hora del
 *     negocio. Solo se permite «todos los días» o «ciertos días de la semana».
 *   - «Qué día»: las reuniones de HOY o de MAÑANA, contado en la zona del negocio a partir de la vez que corre.
 *   - Entra una reunión activa (`status_group = 'active'`), sin el espacio liberado, del área elegida (vacío = todas)
 *     y de una persona elegida (vacío = todas). A quien no tiene ninguna no le corre nada.
 *   - La hora de cada reunión se muestra en la zona de quien la atiende, como `{{booking.start_host}}`.
 */
import { civilDate, startOfDay } from "@/lib/dates";
import { normalizeSpaces, formatSlotLabel } from "@/lib/scheduling/booker/format";
import { getDmLink } from "@/lib/contacts/links";
import { isPlaceholderName } from "@/lib/contacts/anonymous";
import { parseScheduleConfig, WEEKDAY_LABELS, type ScheduleConfig } from "./schedule";

export const DAILY_AGENDA_TRIGGER_TYPE = "daily_agenda";

export type AgendaDay = "today" | "tomorrow";

export interface DailyAgendaConfig {
  /** Solo «todos los días» o «ciertos días de la semana». */
  schedule: ScheduleConfig;
  day: AgendaDay;
  /** Áreas de la agenda (`booking_categories` de nivel área). Vacío = todas. */
  areaIds: string[];
  /** Personas del equipo. Vacío = todas las que atienden. */
  memberIds: string[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuidList(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === "string" && UUID.test(v)))] : [];
}

/**
 * La config del horario de este disparador, para `nextOccurrence` / `isOccurrenceOf`: siempre «todos los días» salvo
 * que diga «ciertos días de la semana». Nunca «una vez» ni «cada mes», aunque la config guardada lo dijera.
 */
export function dailyAgendaSchedule(raw: unknown): ScheduleConfig {
  const data = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return parseScheduleConfig({ ...data, repeat: data.repeat === "weekly" ? "weekly" : "daily" });
}

/** La config guardada (en el nodo o en `triggers.config`), leída con tolerancia. */
export function parseDailyAgendaConfig(raw: unknown): DailyAgendaConfig {
  const data = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    schedule: dailyAgendaSchedule(data),
    day: data.day === "tomorrow" ? "tomorrow" : "today",
    areaIds: uuidList(data.areaIds),
    memberIds: uuidList(data.memberIds),
  };
}

export const DAILY_AGENDA_NO_TIME_PROBLEM = "Elegí la hora en el disparador «Agenda del día de cada persona».";
export const DAILY_AGENDA_NO_WEEKDAYS_PROBLEM = "Elegí al menos un día de la semana en el disparador «Agenda del día de cada persona».";

/** Lo que le falta a la config para poder publicarse. */
export function dailyAgendaProblems(raw: unknown): string[] {
  const { schedule } = parseDailyAgendaConfig(raw);
  const problems: string[] = [];
  if (!schedule.time) problems.push(DAILY_AGENDA_NO_TIME_PROBLEM);
  if (schedule.repeat === "weekly" && schedule.weekdays.length === 0) problems.push(DAILY_AGENDA_NO_WEEKDAYS_PROBLEM);
  return problems;
}

/** Cómo se lee en la tarjeta del lienzo: «Todos los días a las 20:00 · reuniones de mañana». */
export function describeDailyAgenda(raw: unknown, describeSchedule: (raw: unknown) => string): string {
  const config = parseDailyAgendaConfig(raw);
  return `${describeSchedule(config.schedule)} · reuniones de ${config.day === "tomorrow" ? "mañana" : "hoy"}`;
}

export interface AgendaDayRange {
  /** Inicio del día, inclusive. */
  start: Date;
  /** Inicio del día siguiente, exclusivo. */
  end: Date;
  /** «viernes 4/12». */
  label: string;
  /** `AAAA-MM-DD`. */
  iso: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** El día que muestra la agenda (hoy o mañana respecto de la vez que corre), en la zona del negocio. */
export function agendaDayRange(occurrence: Date, day: AgendaDay, timeZone: string): AgendaDayRange {
  const base = civilDate(occurrence, timeZone);
  const shift = day === "tomorrow" ? 1 : 0;
  const target = new Date(Date.UTC(base.year, base.month - 1, base.day + shift));
  const next = new Date(Date.UTC(base.year, base.month - 1, base.day + shift + 1));
  const [y, m, d] = [target.getUTCFullYear(), target.getUTCMonth() + 1, target.getUTCDate()];
  return {
    start: startOfDay(y, m, d, timeZone),
    end: startOfDay(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), timeZone),
    label: `${WEEKDAY_LABELS[target.getUTCDay()].toLowerCase()} ${d}/${m}`,
    iso: `${y}-${pad(m)}-${pad(d)}`,
  };
}

/** Una reunión del día, con lo necesario para la lista. */
export interface AgendaBooking {
  id: string;
  hostUserId: string;
  startAt: string;
  /** La zona de quien atiende guardada en la reunión, si la hay. */
  hostTimezone: string | null;
  /** El área (`category_snapshot.area_id`). */
  areaId: string | null;
  contactName: string | null;
  bookerName: string | null;
  contactPhone: string | null;
  bookerPhone: string | null;
}

export interface AgendaMember {
  userId: string;
  name: string;
  email: string | null;
  /** El WhatsApp de su perfil (`profileWhatsapp`), o null. */
  whatsapp: string | null;
  /** Su zona del perfil de agenda, o la del negocio. */
  timezone: string;
}

/**
 * Las reuniones agrupadas por persona, ordenadas por hora. Solo las personas que siguen en el equipo (`teamIds`), las
 * elegidas (vacío = todas) y las reuniones de las áreas elegidas (vacío = todas). Nadie queda con una lista vacía.
 */
export function groupAgendaByHost(
  bookings: AgendaBooking[],
  opts: { areaIds: string[]; memberIds: string[]; teamIds: ReadonlySet<string> },
): Map<string, AgendaBooking[]> {
  const out = new Map<string, AgendaBooking[]>();
  for (const b of bookings) {
    if (!opts.teamIds.has(b.hostUserId)) continue;
    if (opts.memberIds.length > 0 && !opts.memberIds.includes(b.hostUserId)) continue;
    if (opts.areaIds.length > 0 && (!b.areaId || !opts.areaIds.includes(b.areaId))) continue;
    const list = out.get(b.hostUserId) ?? [];
    list.push(b);
    out.set(b.hostUserId, list);
  }
  for (const list of out.values()) list.sort((a, b) => a.startAt.localeCompare(b.startAt) || a.id.localeCompare(b.id));
  return out;
}

/** El nombre del lead: el del contacto, salvo que sea un relleno (un id, un @usuario); si no, el que escribió al agendar. */
export function agendaLeadName(b: Pick<AgendaBooking, "contactName" | "bookerName">): string {
  const contact = (b.contactName ?? "").trim();
  if (contact && !isPlaceholderName(contact)) return contact;
  const booker = (b.bookerName ?? "").trim();
  return booker || contact || "Sin nombre";
}

/** El link a su WhatsApp (`wa.me/<dígitos>`), o null si no hay un teléfono que sirva. */
export function agendaLeadLink(b: Pick<AgendaBooking, "contactPhone" | "bookerPhone">): string | null {
  return getDmLink("whatsapp", b.contactPhone || b.bookerPhone || null).url;
}

/** Una línea de la lista: «1. Ana — 7:00 a. m.» y, debajo, el link a su WhatsApp (si hay). */
export function agendaLine(index: number, b: AgendaBooking, fallbackTz: string): string {
  const tz = b.hostTimezone || fallbackTz;
  const time = normalizeSpaces(formatSlotLabel(b.startAt, tz, "12h"));
  const link = agendaLeadLink(b);
  return `${index}. ${agendaLeadName(b)} — ${time}${link ? `\n${link}` : ""}`;
}

/**
 * Las variables que el disparador le deja al flujo de cada persona: `{{member.*}}` y `{{agenda.*}}`. La lista va con una
 * línea en blanco entre reunión y reunión.
 */
export function agendaVariables(member: AgendaMember, bookings: AgendaBooking[], day: AgendaDayRange): Record<string, unknown> {
  const list = bookings.map((b, i) => agendaLine(i + 1, b, member.timezone)).join("\n\n");
  const first = bookings[0];
  return {
    member: { name: member.name, email: member.email ?? "", whatsapp: member.whatsapp ?? "" },
    agenda: {
      date: day.label,
      date_iso: day.iso,
      count: bookings.length,
      list,
      first_time: first ? normalizeSpaces(formatSlotLabel(first.startAt, first.hostTimezone || member.timezone, "12h")) : "",
    },
  };
}

/** Las variables que el selector del lienzo ofrece. */
export const DAILY_AGENDA_VARIABLE_PATHS = [
  "member.name",
  "member.whatsapp",
  "member.email",
  "agenda.date",
  "agenda.count",
  "agenda.list",
  "agenda.first_time",
] as const;

/**
 * La clave del disparo de UNA persona (`trigger_fires.dedupe_key`): una misma vez le corre una sola vez a cada una,
 * aunque el trabajo se repita.
 */
export function dailyAgendaFireKey(occurrence: Date, userId: string): string {
  return `agenda:${occurrence.toISOString()}:${userId}`;
}
