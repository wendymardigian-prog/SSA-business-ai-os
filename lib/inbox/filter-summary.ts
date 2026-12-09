/**
 * La barra de filtros de la Bandeja, puesta en palabras (Bloque I, I3).
 *
 * Modulo puro. Consume `countActiveFilters` de `lib/inbox/filters.ts` y no lo
 * reescribe: la semantica de que cuenta como filtro sigue viviendo ahi.
 */

import { DATE_PRESET_LABELS } from "@/lib/dates";
import { accountFilterLabel, type InboxAccount } from "@/lib/inbox/accounts";
import {
  ASSIGNMENT_AI,
  ASSIGNMENT_MINE,
  ASSIGNMENT_UNASSIGNED,
  INBOX_LIST_TYPE_LABELS,
  INBOX_STATUS_LABELS,
  countActiveFilters,
  type InboxFilters,
} from "@/lib/inbox/filters";
import { AWAITING_FILTER_LABELS } from "@/lib/inbox/awaiting";

export interface FilterSummaryCatalog {
  platforms: { value: string; label: string }[];
  /** Las cuentas conectadas (el menu de Canal). Opcional: un catalogo sin ellas nombra solo las plataformas. */
  accounts?: InboxAccount[];
  /** Las plataformas con mas de una cuenta: ahi la cuenta se nombra junto a la red. */
  multiPlatforms?: string[];
  tags: { id: string; name: string }[];
  members: { userId: string; label: string }[];
  /** Las comunidades de WhatsApp con grupos en la bandeja (00344). */
  communities?: { jid: string; subject: string }[];
}

/**
 * Cuantos filtros hay puestos ADENTRO del popover.
 *
 * Canal, estado y chats o grupos viven adentro y cuentan. La busqueda no: tiene
 * su propio icono al lado del boton, y si contara, el boton diria "4" con tres
 * cosas marcadas adentro.
 */
export function countMenuFilters(filters: InboxFilters): number {
  return countActiveFilters({ ...filters, search: "" });
}

function plural(n: number, one: string, many: string): string {
  return n === 1 ? `1 ${one}` : `${n} ${many}`;
}

/** "2026-09-01" -> "1/9". Sin Date: la fecha de la URL ya es de pared. */
function shortDate(iso: string): string {
  const [, month, day] = iso.split("-");
  if (!month || !day) return iso;
  return `${Number(day)}/${Number(month)}`;
}

function dateLabel(filters: InboxFilters): string | null {
  if (!filters.datePreset) return null;
  if (filters.datePreset !== "custom") return DATE_PRESET_LABELS[filters.datePreset];
  const { dateFrom, dateTo } = filters;
  if (dateFrom && dateTo) return `Del ${shortDate(dateFrom)} al ${shortDate(dateTo)}`;
  if (dateFrom) return `Desde el ${shortDate(dateFrom)}`;
  if (dateTo) return `Hasta el ${shortDate(dateTo)}`;
  return DATE_PRESET_LABELS.custom;
}

function assignmentLabel(values: readonly string[], members: FilterSummaryCatalog["members"]): string | null {
  if (values.length === 0) return null;
  if (values.length > 1) return `Asignación: ${values.length} opciones`;
  const assignment = values[0];
  if (assignment === ASSIGNMENT_UNASSIGNED) return "Sin asignar";
  if (assignment === ASSIGNMENT_AI) return "Asignadas al agente IA";
  if (assignment === ASSIGNMENT_MINE) return "Asignadas a mí";
  const member = members.find((m) => m.userId === assignment);
  return member ? `Asignadas a ${member.label}` : "Asignadas a alguien del equipo";
}

/**
 * Las partes del resumen, en el orden en que se leen: estado, chats o grupos,
 * busqueda, canales, tags, asignacion, fecha y las dos marcas del agente.
 *
 * Con uno o dos canales se nombran; con mas, se cuentan. Un tag se nombra; mas
 * de uno, se cuenta. La linea tiene que entrar en una pantalla de telefono.
 */
export function describeInboxFilters(filters: InboxFilters, catalog: FilterSummaryCatalog): string[] {
  const parts: string[] = [INBOX_STATUS_LABELS[filters.status]];

  if (filters.listType) parts.push(INBOX_LIST_TYPE_LABELS[filters.listType]);

  if (filters.communityJid) {
    const community = catalog.communities?.find((c) => c.jid === filters.communityJid);
    parts.push(community ? `Comunidad ${community.subject}` : "Una comunidad");
  }

  if (filters.search) parts.push(`"${filters.search}"`);

  if (filters.channelIds.length > 0) {
    const accounts = filters.channelIds.map((id) => catalog.accounts?.find((a) => a.id === id));
    if (filters.channelIds.length <= 2) {
      accounts.forEach((account, i) => {
        parts.push(account ? accountFilterLabel(account, catalog.multiPlatforms ?? []) : `Cuenta ${i + 1}`);
      });
    } else {
      parts.push(plural(filters.channelIds.length, "cuenta", "cuentas"));
    }
  }

  if (filters.platforms.length > 0) {
    if (filters.platforms.length <= 2) {
      for (const value of filters.platforms) {
        parts.push(catalog.platforms.find((p) => p.value === value)?.label ?? value);
      }
    } else {
      parts.push(plural(filters.platforms.length, "canal", "canales"));
    }
  }

  if (filters.tagIds.length === 1) {
    const tag = catalog.tags.find((t) => t.id === filters.tagIds[0]);
    parts.push(tag ? `#${tag.name}` : "1 tag");
  } else if (filters.tagIds.length > 1) {
    parts.push(plural(filters.tagIds.length, "tag", "tags"));
  }

  const assignment = assignmentLabel(filters.assignment, catalog.members);
  if (assignment) parts.push(assignment);

  const date = dateLabel(filters);
  if (date) parts.push(date);

  if (filters.agentError) parts.push("Con error del agente");
  if (filters.needsHuman) parts.push("Necesita humano");
  if (filters.awaiting) parts.push(AWAITING_FILTER_LABELS[filters.awaiting]);
  if (filters.hideKnown) parts.push("Sin conocidos");
  if (filters.hideCustomers) parts.push("Sin clientes");
  if (filters.onlyUnidentified) parts.push("Sin identificar");

  return parts;
}
