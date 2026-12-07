/**
 * Dashboard General: el contenido de cada panel de detalle (lo que se abre al
 * hacer clic en un número) y el link a la tabla que lo muestra entero.
 *
 * Se arma en el servidor como datos planos; el panel solo los dibuja. Puro.
 */

import { isAttendedBooking, isClose, isConfirmedBooking, isOverdue, isReceivable, NO_SOURCE } from "./definitions";
import { changeText, money, num, pct, shortDay } from "./format";
import { summaryChanges, summaryRates, type GeneralSummary } from "./summary";
import { statusLabel } from "@/lib/scheduling/booking-status";
import type { BookingStatus } from "@/lib/scheduling/types";
import type { GeneralFacts, GeneralPeriod, PaymentFact } from "./types";

export const DRAWER_KEYS = ["contactos", "agendas", "confirmadas", "asistidas", "cierres", "facturacion", "revenue", "morosos", "porcobrar", "seguimientos"] as const;
export type DrawerKey = (typeof DRAWER_KEYS)[number];

export function isDrawerKey(value: unknown): value is DrawerKey {
  return typeof value === "string" && (DRAWER_KEYS as readonly string[]).includes(value);
}

export type Tone = "bad" | "warn" | "good" | "muted" | null;

export interface DrawerCell {
  text: string;
  tone?: Tone;
  align?: "right";
}

export interface DrawerSection {
  title: string;
  sub?: string;
  columns: Array<{ label: string; align?: "right" }>;
  rows: Array<{ href: string | null; cells: DrawerCell[] }>;
  /** «Mostrando 200 de 340»: la tabla tiene el resto. */
  more?: string;
  empty?: string;
}

export interface DrawerData {
  key: DrawerKey;
  title: string;
  stats: Array<{ value: string; label: string; sub?: string; tone?: Tone; subTone?: Tone }>;
  note?: string;
  sections: DrawerSection[];
  filters: string[];
  cta: { label: string; href: string } | null;
}

/** Lo que puede abrir quien mira (los links a otras tablas respetan sus permisos). */
export interface DrawerAccess {
  contacts: boolean;
  agenda: boolean;
  sales: boolean;
}

const MAX_ROWS = 200;

const contactHref = (id: string | null) => (id ? `/dashboard/contacts/${id}` : null);

function more(total: number): string | undefined {
  return total > MAX_ROWS ? `Mostrando ${num(MAX_ROWS)} de ${num(total)}. La tabla tiene el resto.` : undefined;
}

/** Links a otras pantallas con el filtro que esas pantallas ya entienden por URL. */
export function tableLinks(period: GeneralPeriod, salesAreaId: string | null) {
  const range = period.fromDay ? `${period.fromDay}..${period.toDay}` : null;
  const agenda = (statuses: string[]) => {
    const p = new URLSearchParams();
    if (period.fromIso) {
      p.set("desde", period.fromIso);
      p.set("hasta", period.toIso);
    } else p.set("rango", "todo");
    if (salesAreaId) p.append("categoria", salesAreaId);
    for (const s of statuses) p.append("estado", s);
    return `/dashboard/agenda?${p.toString()}`;
  };
  const sales = () => {
    const p = new URLSearchParams();
    if (period.fromDay) {
      p.set("desde", period.fromDay);
      p.set("hasta", period.toDay);
    }
    const q = p.toString();
    return q ? `/dashboard/ventas?${q}` : "/dashboard/ventas";
  };
  const payments = (params: Record<string, string>) => `/dashboard/ventas/pagos?${new URLSearchParams(params).toString()}`;
  return {
    contacts: range ? `/dashboard/contacts?${new URLSearchParams({ creado: range }).toString()}` : "/dashboard/contacts",
    agenda,
    sales,
    paid: () => payments(period.fromDay ? { estado: "paid", cobro_desde: period.fromDay, cobro_hasta: period.toDay } : { estado: "paid" }),
    overdue: () => payments({ pastilla: "morosos" }),
    receivable: () =>
      payments(period.dueFrom ? { estado: "overdue,scheduled", vence_desde: period.dueFrom, vence_hasta: period.dueTo } : { estado: "overdue,scheduled" }),
    followups: () => `/dashboard/contacts?${new URLSearchParams({ seguimiento: period.dueFrom ? `${period.dueFrom}..${period.dueTo}` : "vencido" }).toString()}`,
  };
}

const CONFIRMED_STATUSES = ["scheduled", "confirmed", "no_show", "followup_warm", "followup_cold", "sale", "not_qualified"];
const ATTENDED_STATUSES = ["followup_warm", "followup_cold", "sale", "not_qualified"];

function label(status: string): string {
  try {
    return statusLabel(status as BookingStatus);
  } catch {
    return status;
  }
}

export function buildDrawer(key: DrawerKey, s: GeneralSummary, facts: GeneralFacts, period: GeneralPeriod, access: DrawerAccess): DrawerData {
  const changes = summaryChanges(s);
  const rates = summaryRates(s);
  const links = tableLinks(period, facts.salesAreaId);
  const name = (id: string | null) => (id ? facts.nameOf[id] ?? "Sin acceso" : "Sin contacto");
  const member = (id: string | null) => (id ? facts.memberName[id] ?? "—" : "—");
  const source = (id: string | null) => (id ? facts.sourceOf[id] ?? NO_SOURCE : NO_SOURCE);
  const inPeriod = (day: string | null) => day !== null && (period.fromDay === null || day >= period.fromDay) && day <= period.toDay;
  const periodFilter = period.fromDay ? `${shortDay(period.fromDay)} al ${shortDay(period.toDay)}` : "Todo el historial";
  const changeSub = (v: number | null) => {
    const c = changeText(v);
    return c ? { sub: `${c.text}${period.prevLabel ? ` (${period.prevLabel})` : ""}`, subTone: (c.tone === "down" ? "bad" : c.tone === "up" ? "good" : "muted") as Tone } : {};
  };

  // Reuniones del período, por persona (la última reunión de cada una).
  const periodBookings = facts.bookings.filter((b) => inPeriod(b.day));
  const bookingRows = (filter: (status: string, group: string) => boolean) => {
    const list = periodBookings.filter((b) => filter(b.status, b.statusGroup)).sort((a, b) => (a.at < b.at ? 1 : -1));
    return {
      total: list.length,
      rows: list.slice(0, MAX_ROWS).map((b) => ({
        href: contactHref(b.contactId),
        cells: [
          { text: name(b.contactId) },
          { text: shortDay(b.day) },
          { text: label(b.status) },
          { text: member(b.hostId) },
          { text: source(b.contactId) },
        ],
      })),
    };
  };
  const bookingColumns = [{ label: "Persona" }, { label: "Fecha" }, { label: "Estado del closer" }, { label: "Closer" }, { label: "Fuente" }];

  const paymentRows = (list: PaymentFact[], dateOf: (p: PaymentFact) => string | null) =>
    list.slice(0, MAX_ROWS).map((p) => ({
      href: p.saleId && access.sales ? `/dashboard/ventas/${p.saleId}` : contactHref(p.contactId),
      cells: [
        { text: name(p.contactId) },
        { text: shortDay(dateOf(p)) },
        { text: member(p.vendedorId) },
        { text: p.method ? facts.methodName[p.method] ?? p.method : "—" },
        { text: money(p.amountCents), align: "right" as const, tone: (isOverdue(p.status, p.dueDate, period.today) ? "bad" : null) as Tone },
      ],
    }));
  const paymentColumns = (dateLabel: string) => [{ label: "Persona" }, { label: dateLabel }, { label: "Closer" }, { label: "Método" }, { label: "Monto", align: "right" as const }];

  switch (key) {
    case "contactos": {
      const total = s.contacts.now ?? 0;
      return {
        key,
        title: "Contactos",
        stats: [{ value: num(s.contacts.now), label: `contactos creados · ${period.label}`, ...changeSub(changes.contacts) }],
        note: facts.contactDaysFailed ? "No se pudieron contar los contactos de este período. Probá de nuevo en un rato." : undefined,
        sections: [
          {
            title: "Por fuente",
            sub: "Primera fuente de cada contacto",
            columns: [{ label: "Fuente" }, { label: "Contactos", align: "right" }, { label: "% del total", align: "right" }],
            rows: s.bySource.map((r) => ({ href: null, cells: [{ text: r.source }, { text: num(r.contacts), align: "right" }, { text: pct(total ? r.contacts / total : null), align: "right" }] })),
          },
          {
            title: "Los más recientes",
            sub: facts.recentContacts.length >= 100 ? "Los últimos 100" : undefined,
            columns: [{ label: "Persona" }, { label: "Creado" }, { label: "Fuente" }],
            rows: facts.recentContacts.map((c) => ({ href: contactHref(c.id), cells: [{ text: c.name }, { text: shortDay(c.day) }, { text: c.source }] })),
            empty: "No hay contactos nuevos en este período.",
          },
        ],
        filters: [`Creado: ${periodFilter}`],
        cta: access.contacts ? { label: "Ver en la tabla de Contactos", href: links.contacts } : null,
      };
    }
    case "agendas": {
      const r = bookingRows(() => true);
      return {
        key,
        title: "Agendas",
        stats: [
          { value: num(s.funnel.agendas), label: "personas con agenda", sub: "lo que muestra el embudo", ...changeSub(changes.agendas) },
          { value: num(s.funnel.citas), label: "agendas (reuniones)", sub: "lo que vas a ver en la tabla", tone: "muted" },
        ],
        note:
          s.funnel.citas > s.funnel.agendas
            ? `La diferencia son personas que tuvieron más de una reunión en el período. El embudo cuenta a cada persona una vez; la tabla de Agenda muestra una fila por reunión.`
            : undefined,
        sections: [{ title: "Reuniones de ventas", columns: bookingColumns, rows: r.rows, more: more(r.total), empty: "No hay reuniones de ventas en este período." }],
        filters: [`Fecha de la reunión: ${periodFilter}`, "Área: Ventas"],
        cta: access.agenda ? { label: "Ver en la tabla de Agenda", href: links.agenda([]) } : null,
      };
    }
    case "confirmadas": {
      const r = bookingRows((status) => isConfirmedBooking(status));
      return {
        key,
        title: "Confirmadas",
        stats: [
          { value: num(s.funnel.confirmadas), label: "personas confirmadas", ...changeSub(changes.confirmadas) },
          { value: num(s.funnel.citasConfirmadas), label: "reuniones confirmadas", tone: "muted" },
        ],
        note: "Si una persona tiene una reunión cancelada y otra confirmada, cuenta solo como confirmada y no suma a canceladas.",
        sections: [
          { title: "Reuniones confirmadas", columns: bookingColumns, rows: r.rows, more: more(r.total), empty: "Ninguna reunión confirmada en este período." },
          {
            title: "Por qué no confirmaron",
            sub: `${num(s.funnel.canceladas)} personas · ${pct(rates.cancelled)} de las agendas`,
            columns: [{ label: "Estado" }, { label: "Personas", align: "right" }, { label: "% de las agendas", align: "right" }],
            rows: s.funnel.cancelBy.map((c) => ({ href: null, cells: [{ text: c.label }, { text: num(c.count), align: "right" }, { text: pct(s.funnel.agendas ? c.count / s.funnel.agendas : null), align: "right" }] })),
          },
        ],
        filters: [`Fecha de la reunión: ${periodFilter}`, "Área: Ventas", "Sin canceladas ni reagendadas"],
        cta: access.agenda ? { label: "Ver en la tabla de Agenda", href: links.agenda(CONFIRMED_STATUSES) } : null,
      };
    }
    case "asistidas": {
      const r = bookingRows((_, group) => isAttendedBooking(group));
      return {
        key,
        title: "Asistidas",
        stats: [
          { value: num(s.funnel.asistidas), label: "personas que asistieron", ...changeSub(changes.asistidas) },
          { value: num(s.funnel.citasAsistidas), label: "reuniones asistidas", tone: "muted" },
          { value: pct(rates.showRate), label: "show rate", sub: "asistidas ÷ confirmadas" },
        ],
        note: "Asistida es una reunión con resultado cargado (seguimiento, venta o no califica). Si el equipo no carga el resultado, la reunión no cuenta como asistida y el show rate sale más bajo.",
        sections: [{ title: "Reuniones asistidas", columns: bookingColumns, rows: r.rows, more: more(r.total), empty: "Ninguna reunión con resultado en este período." }],
        filters: [`Fecha de la reunión: ${periodFilter}`, "Área: Ventas", "Con resultado"],
        cta: access.agenda ? { label: "Ver en la tabla de Agenda", href: links.agenda(ATTENDED_STATUSES) } : null,
      };
    }
    case "cierres":
    case "revenue": {
      const closes = facts.sales.filter((x) => inPeriod(x.day) && isClose(x.status)).sort((a, b) => (a.day < b.day ? 1 : -1));
      const agended = s.funnel.agended;
      const before = new Set(facts.bookedBefore);
      const origin = (contactId: string | null) =>
        contactId && agended.has(contactId) ? "Agenda en el período" : contactId && before.has(contactId) ? "Agenda anterior" : "Sin agenda";
      const rows = closes.slice(0, MAX_ROWS).map((x) => ({
        href: access.sales ? `/dashboard/ventas/${x.id}` : contactHref(x.contactId),
        cells: [
          { text: name(x.contactId) },
          { text: shortDay(x.day) },
          { text: origin(x.contactId) },
          { text: x.product ?? "—" },
          { text: member(x.vendedorId) },
          { text: money(x.amountCents), align: "right" as const },
        ],
      }));
      const isRevenue = key === "revenue";
      return {
        key,
        title: isRevenue ? "Revenue generado" : "Cierres",
        stats: isRevenue
          ? [
              { value: money(s.closes.revenueCents), label: `valor de las ${num(s.closes.total)} ventas cerradas` },
              { value: money(s.cash.now.cents), label: "facturación del período", sub: "lo que entró", tone: "muted" },
            ]
          : [
              { value: num(s.closes.total), label: "cierres totales", ...changeSub(changes.closes) },
              { value: num(s.closes.withBookingInPeriod), label: "con agenda en el período" },
              { value: num(s.closes.withBookingBefore), label: "con agenda en meses anteriores" },
              { value: num(s.closes.withoutBooking), label: "sin agenda", sub: "referido, webinar, directa" },
            ],
        note: isRevenue
          ? "Es el valor total de cada venta cerrada en el período, se haya cobrado o no. Difiere de la facturación por los planes en cuotas."
          : s.closes.awaitingFirstPayment > 0
            ? `Además hay ${num(s.closes.awaitingFirstPayment)} ventas cargadas sin su primer pago: no cuentan como cierre hasta que entra.`
            : undefined,
        sections: [
          {
            title: "Cierres del período",
            columns: [{ label: "Persona" }, { label: "Fecha" }, { label: "Origen" }, { label: "Producto" }, { label: "Closer" }, { label: "Total", align: "right" }],
            rows,
            more: more(closes.length),
            empty: "No hay ventas cerradas en este período.",
          },
        ],
        filters: [`Fecha de la venta: ${periodFilter}`, "Sin anuladas, reembolsadas ni sin primer pago"],
        cta: access.sales ? { label: "Ver en la tabla de Ventas", href: links.sales() } : null,
      };
    }
    case "facturacion": {
      const paid = facts.payments.filter((p) => p.status === "paid" && inPeriod(p.paidOn)).sort((a, b) => ((a.paidOn ?? "") < (b.paidOn ?? "") ? 1 : -1));
      return {
        key,
        title: "Facturación total",
        stats: [
          { value: money(s.cash.now.cents), label: `cobrado · ${num(s.cash.now.count)} pagos`, ...changeSub(changes.cash) },
          { value: money(s.closes.revenueCents), label: "revenue generado", sub: "valor de lo vendido", tone: "muted" },
        ],
        note: "Incluye cuotas de ventas de meses anteriores. Por eso la facturación no coincide con el revenue generado. Los reembolsos restan.",
        sections: [{ title: "Pagos cobrados", columns: paymentColumns("Cobrado"), rows: paymentRows(paid, (p) => p.paidOn), more: more(paid.length), empty: "No se cobró nada en este período." }],
        filters: [`Cobrado: ${periodFilter}`, "Estado: cobrado"],
        cta: access.sales ? { label: "Ver en la tabla de Pagos", href: links.paid() } : null,
      };
    }
    case "morosos": {
      const all = facts.payments.filter((p) => isOverdue(p.status, p.dueDate, period.today)).sort((a, b) => ((a.dueDate ?? "") < (b.dueDate ?? "") ? 1 : -1));
      const inDue = (p: PaymentFact) => p.dueDate !== null && (period.dueFrom === null || p.dueDate >= period.dueFrom) && p.dueDate <= period.dueTo;
      const ofPeriod = all.filter(inDue);
      const older = all.filter((p) => !inDue(p));
      return {
        key,
        title: "Morosos",
        stats: [
          { value: money(s.overdue.period.cents), label: `del período · ${num(s.overdue.period.count)} pagos` },
          { value: money(s.overdue.all.cents), label: `histórico · ${num(s.overdue.all.count)} pagos`, tone: "bad" },
          { value: money(s.overdue.over90.cents), label: `más de 90 días · ${num(s.overdue.over90.count)} pagos`, sub: "candidatos a incobrables", tone: "muted" },
        ],
        note: "Pagos programados cuya fecha ya pasó y no se cobraron: los marcados como morosos y los programados ya vencidos.",
        sections: [
          { title: "Del período", sub: period.dueFrom ? `vencen ${shortDay(period.dueFrom)} al ${shortDay(period.dueTo)}` : undefined, columns: paymentColumns("Venció"), rows: paymentRows(ofPeriod, (p) => p.dueDate), more: more(ofPeriod.length), empty: "Ningún pago vencido en este período." },
          ...(period.dueFrom ? [{ title: "Anteriores al período", columns: paymentColumns("Venció"), rows: paymentRows(older, (p) => p.dueDate), more: more(older.length), empty: "No hay morosos anteriores." }] : []),
        ],
        filters: ["Estado: moroso o vencido"],
        cta: access.sales ? { label: "Ver en la tabla de Pagos", href: links.overdue() } : null,
      };
    }
    case "porcobrar": {
      const open = facts.payments.filter((p) => isReceivable(p.status)).sort((a, b) => ((a.dueDate ?? "") < (b.dueDate ?? "") ? -1 : 1));
      const inDue = (p: PaymentFact) => p.dueDate !== null && (period.dueFrom === null || p.dueDate >= period.dueFrom) && p.dueDate <= period.dueTo;
      const ofPeriod = open.filter(inDue);
      const later = open.filter((p) => p.dueDate !== null && p.dueDate > period.dueTo);
      return {
        key,
        title: "Por cobrar",
        stats: [
          { value: money(s.receivable.period.cents), label: `del período · ${num(s.receivable.period.count)} pagos`, sub: `${money(s.receivable.periodFuture.cents)} por vencer` },
          { value: money(s.receivable.all.cents), label: `total · ${num(s.receivable.all.count)} pagos`, sub: `${money(s.overdue.all.cents)} vencidos + ${money(s.receivable.future.cents)} por vencer`, tone: "muted" },
        ],
        note: "Pagos que todavía no se cobraron, incluidos los morosos (en rojo).",
        sections: [
          { title: "Del período", sub: period.dueFrom ? `vencen ${shortDay(period.dueFrom)} al ${shortDay(period.dueTo)}` : undefined, columns: paymentColumns("Vence"), rows: paymentRows(ofPeriod, (p) => p.dueDate), more: more(ofPeriod.length), empty: "Nada por cobrar en este período." },
          { title: "Próximos meses", columns: paymentColumns("Vence"), rows: paymentRows(later, (p) => p.dueDate), more: more(later.length), empty: "No hay pagos programados para después." },
        ],
        filters: ["Estado: programado o moroso", ...(period.dueFrom ? [`Vence: ${shortDay(period.dueFrom)} al ${shortDay(period.dueTo)}`] : [])],
        cta: access.sales ? { label: "Ver en la tabla de Pagos", href: links.receivable() } : null,
      };
    }
    case "seguimientos": {
      const inDue = (day: string) => (period.dueFrom === null || day >= period.dueFrom) && day <= period.dueTo;
      const ofPeriod = facts.followups.filter((f) => inDue(f.day));
      const overdueBefore = facts.followups.filter((f) => f.day < period.today && !inDue(f.day)).sort((a, b) => (a.day < b.day ? 1 : -1));
      const row = (f: { id: string; name: string; day: string; vendedorId: string | null }) => ({
        href: contactHref(f.id),
        cells: [{ text: f.name }, { text: shortDay(f.day), tone: (f.day < period.today ? "bad" : null) as Tone }, { text: member(f.vendedorId) }],
      });
      const cols = [{ label: "Persona" }, { label: "Próximo seguimiento" }, { label: "Vendedor" }];
      return {
        key,
        title: "Seguimientos",
        stats: [
          { value: num(s.followups.period), label: "programados en el período", sub: `${num(s.followups.periodOverdue)} ya vencidos · ${num(s.followups.periodUpcoming)} próximos` },
          { value: num(s.followups.overdue), label: "vencidos", sub: "con la fecha antes de hoy", tone: "bad" },
        ],
        note: "Contactos con fecha de próximo seguimiento. Los que no tienen fecha cargada no aparecen acá.",
        sections: [
          { title: "Programados en el período", columns: cols, rows: ofPeriod.slice(0, MAX_ROWS).map(row), more: more(ofPeriod.length), empty: "Ningún seguimiento en este período." },
          ...(period.dueFrom ? [{ title: "Vencidos antes del período", columns: cols, rows: overdueBefore.slice(0, MAX_ROWS).map(row), more: more(overdueBefore.length), empty: "Ninguno." }] : []),
        ],
        filters: [period.dueFrom ? `Próximo seguimiento: ${shortDay(period.dueFrom)} al ${shortDay(period.dueTo)}` : "Próximo seguimiento: vencido"],
        cta: access.contacts ? { label: "Ver en la tabla de Contactos", href: links.followups() } : null,
      };
    }
  }
}

/** Todos los paneles de una vez (son datos chicos: cada lista tiene tope). */
export function buildAllDrawers(s: GeneralSummary, facts: GeneralFacts, period: GeneralPeriod, access: DrawerAccess): Record<DrawerKey, DrawerData> {
  return Object.fromEntries(DRAWER_KEYS.map((k) => [k, buildDrawer(k, s, facts, period, access)])) as Record<DrawerKey, DrawerData>;
}
