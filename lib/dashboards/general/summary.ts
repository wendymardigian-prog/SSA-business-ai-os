/**
 * Dashboard General: los números de arriba (embudo, resultado, cobranza y la
 * tabla por fuente), a partir de lo que trajo el cargador.
 *
 * Puro: lo prueba `summary.test.ts` con casos chicos y contados a mano.
 */

import {
  CANCEL_REASONS,
  NO_SOURCE,
  OTHER_SOURCES,
  change,
  isAttendedBooking,
  isAwaitingFirstPayment,
  isClose,
  isConfirmedBooking,
  isOverdue,
  isReceivable,
  ratio,
} from "./definitions";
import { addDays } from "./buckets";
import type { BookingFact, GeneralFacts, GeneralPeriod, PaymentFact, SaleFact } from "./types";

const inRange = (day: string | null, from: string | null, to: string | null) =>
  day !== null && (from === null || day >= from) && (to === null || day <= to);

export interface PersonFunnel {
  /** Personas con al menos una reunión de ventas. */
  agendas: number;
  /** Reuniones (citas) detrás de esas personas. */
  citas: number;
  confirmadas: number;
  citasConfirmadas: number;
  asistidas: number;
  citasAsistidas: number;
  /** Personas que no llegaron al calendario, por el estado de su última reunión. */
  cancelBy: Array<{ status: string; label: string; triage: boolean; count: number }>;
  canceladas: number;
  enTriaje: number;
  agended: Set<string>;
  confirmed: Set<string>;
  attended: Set<string>;
}

/** El embudo en personas: una persona con dos reuniones cuenta una vez. */
export function personFunnel(bookings: readonly BookingFact[]): PersonFunnel {
  const byContact = new Map<string, BookingFact[]>();
  for (const b of bookings) {
    if (!b.contactId) continue;
    const list = byContact.get(b.contactId) ?? [];
    list.push(b);
    byContact.set(b.contactId, list);
  }
  const agended = new Set<string>();
  const confirmed = new Set<string>();
  const attended = new Set<string>();
  const cancelCount = new Map<string, number>();
  let citas = 0;
  let citasConfirmadas = 0;
  let citasAsistidas = 0;

  for (const [contactId, list] of byContact) {
    agended.add(contactId);
    citas += list.length;
    const conf = list.filter((b) => isConfirmedBooking(b.status));
    citasConfirmadas += conf.length;
    const att = list.filter((b) => isAttendedBooking(b.statusGroup));
    citasAsistidas += att.length;
    if (conf.length > 0) confirmed.add(contactId);
    else {
      // Sin ninguna confirmada: cuenta por el estado de su última reunión.
      const last = [...list].sort((a, b) => (a.at < b.at ? 1 : -1))[0];
      cancelCount.set(last.status, (cancelCount.get(last.status) ?? 0) + 1);
    }
    if (att.length > 0) attended.add(contactId);
  }

  const cancelBy = CANCEL_REASONS.map((r) => ({ status: r.status, label: r.label, triage: r.triage, count: cancelCount.get(r.status) ?? 0 }));
  const canceladas = cancelBy.reduce((s, r) => s + r.count, 0);
  return {
    agendas: agended.size,
    citas,
    confirmadas: confirmed.size,
    citasConfirmadas,
    asistidas: attended.size,
    citasAsistidas,
    cancelBy,
    canceladas,
    enTriaje: cancelBy.filter((r) => r.triage).reduce((s, r) => s + r.count, 0),
    agended,
    confirmed,
    attended,
  };
}

/** La fecha de la primera venta (cierre) de cada contacto desde un día dado. */
export function buyersSince(sales: readonly SaleFact[], fromDay: string | null): Map<string, string> {
  const out = new Map<string, string>();
  for (const s of sales) {
    if (!s.contactId || !isClose(s.status)) continue;
    if (fromDay !== null && s.day < fromDay) continue;
    const prev = out.get(s.contactId);
    if (!prev || s.day < prev) out.set(s.contactId, s.day);
  }
  return out;
}

export interface MoneyBox {
  cents: number;
  count: number;
}

const box = (rows: readonly PaymentFact[]): MoneyBox => ({ cents: rows.reduce((s, p) => s + p.amountCents, 0), count: rows.length });

export interface SourceRow {
  source: string;
  contacts: number;
  agendas: number;
  confirmadas: number;
  asistidas: number;
  ventas: number;
  cashCents: number;
}

export interface GeneralSummary {
  contacts: { now: number | null; prev: number | null };
  funnel: PersonFunnel;
  prevFunnel: { agendas: number; confirmadas: number; asistidas: number } | null;
  /** Personas agendadas en el período que ya compraron (hasta hoy). */
  agendaBuyers: number;
  confirmedBuyers: number;
  attendedBuyers: number;
  /** Compraron sin llegar a la llamada. */
  buyersWithoutAttending: number;
  closes: {
    total: number;
    prev: number | null;
    withBookingInPeriod: number;
    withBookingBefore: number;
    withoutBooking: number;
    awaitingFirstPayment: number;
    revenueCents: number;
  };
  cash: { now: MoneyBox; prev: MoneyBox | null };
  overdue: { period: MoneyBox; all: MoneyBox; over90: MoneyBox; markedOverdue: MoneyBox; pastScheduled: MoneyBox };
  receivable: { period: MoneyBox; periodFuture: MoneyBox; all: MoneyBox; future: MoneyBox };
  followups: { period: number; periodOverdue: number; periodUpcoming: number; overdue: number };
  bySource: SourceRow[];
  sourceTotal: SourceRow;
  /** Peso de «Sin fuente» en las ventas, para el aviso. */
  noSourceSales: { ventas: number; cashCents: number };
}

/** Cuántas fuentes se muestran con nombre; el resto va a «Otras fuentes». */
export const SOURCE_ROWS = 5;

export function computeSummary(facts: GeneralFacts, period: GeneralPeriod): GeneralSummary {
  const { fromDay, toDay, today, prevFromDay, prevToDay } = period;
  const hasPrev = prevFromDay !== null && prevToDay !== null;

  // Contactos
  const contactsIn = (from: string | null, to: string | null) =>
    facts.contactDays.filter((c) => inRange(c.day, from, to)).reduce((s, c) => s + c.count, 0);
  const contactsNow = facts.contactDaysFailed ? null : contactsIn(fromDay, toDay);
  const contactsPrev = facts.contactDaysFailed || !hasPrev ? null : contactsIn(prevFromDay, prevToDay);

  // Embudo
  const periodBookings = facts.bookings.filter((b) => inRange(b.day, fromDay, toDay));
  const funnel = personFunnel(periodBookings);
  const prevFunnel = hasPrev ? personFunnel(facts.bookings.filter((b) => inRange(b.day, prevFromDay, prevToDay))) : null;

  const buyers = buyersSince(facts.sales, fromDay);
  const agendaBuyers = [...funnel.agended].filter((c) => buyers.has(c)).length;
  const confirmedBuyers = [...funnel.confirmed].filter((c) => buyers.has(c)).length;
  const attendedBuyers = [...funnel.attended].filter((c) => buyers.has(c)).length;

  // Cierres
  const periodSales = facts.sales.filter((s) => inRange(s.day, fromDay, toDay));
  const closes = periodSales.filter((s) => isClose(s.status));
  const before = new Set(facts.bookedBefore);
  let withBookingInPeriod = 0;
  let withBookingBefore = 0;
  for (const s of closes) {
    if (s.contactId && funnel.agended.has(s.contactId)) withBookingInPeriod++;
    else if (s.contactId && before.has(s.contactId)) withBookingBefore++;
  }
  const prevCloses = hasPrev ? facts.sales.filter((s) => inRange(s.day, prevFromDay, prevToDay) && isClose(s.status)).length : null;

  // Plata
  const paid = (from: string | null, to: string | null) => facts.payments.filter((p) => p.status === "paid" && inRange(p.paidOn, from, to));
  const overdueAll = facts.payments.filter((p) => isOverdue(p.status, p.dueDate, today));
  const inDue = (p: PaymentFact) => inRange(p.dueDate, period.dueFrom, period.dueTo);
  const receivableAll = facts.payments.filter((p) => isReceivable(p.status));
  const future = receivableAll.filter((p) => !isOverdue(p.status, p.dueDate, today));
  const limit90 = addDays(today, -90);

  // Seguimientos
  const followPeriod = facts.followups.filter((f) => inRange(f.day, period.dueFrom, period.dueTo));

  // Por fuente
  const sourceOf = (contactId: string | null) => (contactId ? facts.sourceOf[contactId] ?? NO_SOURCE : NO_SOURCE);
  const rows = new Map<string, SourceRow>();
  const row = (source: string) => {
    let r = rows.get(source);
    if (!r) {
      r = { source, contacts: 0, agendas: 0, confirmadas: 0, asistidas: 0, ventas: 0, cashCents: 0 };
      rows.set(source, r);
    }
    return r;
  };
  for (const c of facts.contactDays) if (inRange(c.day, fromDay, toDay)) row(c.source).contacts += c.count;
  for (const id of funnel.agended) row(sourceOf(id)).agendas++;
  for (const id of funnel.confirmed) row(sourceOf(id)).confirmadas++;
  for (const id of funnel.attended) row(sourceOf(id)).asistidas++;
  for (const s of closes) row(sourceOf(s.contactId)).ventas++;
  for (const p of paid(fromDay, toDay)) row(sourceOf(p.contactId)).cashCents += p.amountCents;

  const sorted = [...rows.values()].sort((a, b) => b.contacts - a.contacts || b.ventas - a.ventas || a.source.localeCompare(b.source));
  const named = sorted.filter((r) => r.source !== NO_SOURCE).slice(0, SOURCE_ROWS);
  const namedSet = new Set(named.map((r) => r.source));
  const noSource = rows.get(NO_SOURCE);
  const others: SourceRow = { source: OTHER_SOURCES, contacts: 0, agendas: 0, confirmadas: 0, asistidas: 0, ventas: 0, cashCents: 0 };
  for (const r of sorted) {
    if (namedSet.has(r.source) || r.source === NO_SOURCE) continue;
    others.contacts += r.contacts;
    others.agendas += r.agendas;
    others.confirmadas += r.confirmadas;
    others.asistidas += r.asistidas;
    others.ventas += r.ventas;
    others.cashCents += r.cashCents;
  }
  const bySource = [...named, ...(noSource ? [noSource] : []), ...(others.contacts + others.agendas + others.ventas + others.cashCents > 0 ? [others] : [])];
  const sourceTotal = [...rows.values()].reduce<SourceRow>(
    (t, r) => ({
      source: "Total",
      contacts: t.contacts + r.contacts,
      agendas: t.agendas + r.agendas,
      confirmadas: t.confirmadas + r.confirmadas,
      asistidas: t.asistidas + r.asistidas,
      ventas: t.ventas + r.ventas,
      cashCents: t.cashCents + r.cashCents,
    }),
    { source: "Total", contacts: 0, agendas: 0, confirmadas: 0, asistidas: 0, ventas: 0, cashCents: 0 },
  );

  return {
    contacts: { now: contactsNow, prev: contactsPrev },
    funnel,
    prevFunnel: prevFunnel ? { agendas: prevFunnel.agendas, confirmadas: prevFunnel.confirmadas, asistidas: prevFunnel.asistidas } : null,
    agendaBuyers,
    confirmedBuyers,
    attendedBuyers,
    buyersWithoutAttending: agendaBuyers - attendedBuyers,
    closes: {
      total: closes.length,
      prev: prevCloses,
      withBookingInPeriod,
      withBookingBefore,
      withoutBooking: closes.length - withBookingInPeriod - withBookingBefore,
      awaitingFirstPayment: periodSales.filter((s) => isAwaitingFirstPayment(s.status)).length,
      revenueCents: closes.reduce((s, c) => s + c.amountCents, 0),
    },
    cash: { now: box(paid(fromDay, toDay)), prev: hasPrev ? box(paid(prevFromDay, prevToDay)) : null },
    overdue: {
      period: box(overdueAll.filter(inDue)),
      all: box(overdueAll),
      over90: box(overdueAll.filter((p) => p.dueDate !== null && p.dueDate < limit90)),
      markedOverdue: box(overdueAll.filter((p) => p.status === "overdue")),
      pastScheduled: box(overdueAll.filter((p) => p.status !== "overdue")),
    },
    receivable: {
      period: box(receivableAll.filter(inDue)),
      periodFuture: box(future.filter(inDue)),
      all: box(receivableAll),
      future: box(future),
    },
    followups: {
      period: followPeriod.length,
      periodOverdue: followPeriod.filter((f) => f.day < today).length,
      periodUpcoming: followPeriod.filter((f) => f.day >= today).length,
      overdue: facts.followups.filter((f) => f.day < today).length,
    },
    bySource,
    sourceTotal,
    noSourceSales: { ventas: noSource?.ventas ?? 0, cashCents: noSource?.cashCents ?? 0 },
  };
}

/** Las variaciones contra el período anterior, todas juntas. */
export function summaryChanges(s: GeneralSummary) {
  return {
    contacts: s.contacts.now === null ? null : change(s.contacts.now, s.contacts.prev),
    agendas: s.prevFunnel ? change(s.funnel.agendas, s.prevFunnel.agendas) : null,
    confirmadas: s.prevFunnel ? change(s.funnel.confirmadas, s.prevFunnel.confirmadas) : null,
    asistidas: s.prevFunnel ? change(s.funnel.asistidas, s.prevFunnel.asistidas) : null,
    closes: change(s.closes.total, s.closes.prev),
    cash: s.cash.prev ? change(s.cash.now.cents, s.cash.prev.cents) : null,
  };
}

/** Las tasas entre pasos del embudo. */
export function summaryRates(s: GeneralSummary) {
  const f = s.funnel;
  return {
    contactToAgenda: s.contacts.now === null ? null : ratio(f.agendas, s.contacts.now),
    agendaToConfirmed: ratio(f.confirmadas, f.agendas),
    cancelled: ratio(f.canceladas, f.agendas),
    showRate: ratio(f.asistidas, f.confirmadas),
    closingOnAttended: ratio(s.attendedBuyers, f.asistidas),
    closingOnConfirmed: ratio(s.confirmedBuyers, f.confirmadas),
    closingOnAgendas: ratio(s.agendaBuyers, f.agendas),
    contactToClose: s.contacts.now === null ? null : ratio(s.agendaBuyers, s.contacts.now),
  };
}
