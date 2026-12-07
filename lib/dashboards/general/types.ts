/**
 * Dashboard General: lo que el cargador trae de la base, ya convertido a una
 * forma chica y serializable (viaja al navegador, donde se arman los gráficos
 * sin volver al servidor).
 *
 * Plata siempre en céntimos enteros (USD). Fechas: días civiles `AAAA-MM-DD`
 * en la zona de quien mira.
 */

export interface BookingFact {
  id: string;
  contactId: string | null;
  /** Día de la reunión (start_at) en la zona de quien mira. */
  day: string;
  /** start_at, para ordenar las reuniones de una misma persona. */
  at: string;
  status: string;
  statusGroup: string;
  hostId: string | null;
}

export interface SaleFact {
  id: string;
  contactId: string | null;
  /** sale_date (ya es un día civil). */
  day: string;
  amountCents: number;
  status: string;
  financing: string | null;
  vendedorId: string | null;
  product: string | null;
}

export interface PaymentFact {
  id: string;
  saleId: string | null;
  contactId: string | null;
  amountCents: number;
  status: string;
  dueDate: string | null;
  paidOn: string | null;
  method: string | null;
  financing: string | null;
  vendedorId: string | null;
}

/** Contactos nuevos de un día, por fuente (lo agrupa la base: `dashboard_general_contacts`). */
export interface ContactDayFact {
  day: string;
  source: string;
  count: number;
}

export interface FollowupFact {
  id: string;
  name: string;
  day: string;
  vendedorId: string | null;
}

export interface GeneralFacts {
  bookings: BookingFact[];
  sales: SaleFact[];
  payments: PaymentFact[];
  contactDays: ContactDayFact[];
  /** null = la base no pudo contar los contactos (p. ej. falta la migración). */
  contactDaysFailed: boolean;
  /** Primera fuente de cada contacto que aparece en una reunión, venta o pago. */
  sourceOf: Record<string, string>;
  /** Nombres de esos contactos (solo lo que la RLS deja ver). */
  nameOf: Record<string, string>;
  /** Contactos (de las ventas del período) con una reunión de ventas ANTES del período. */
  bookedBefore: string[];
  /** Nombres del equipo (anfitriones y vendedores). */
  memberName: Record<string, string>;
  /** Nombre de cada método de pago. */
  methodName: Record<string, string>;
  /** Últimos contactos creados en el período, para el panel de Contactos. */
  recentContacts: Array<{ id: string; name: string; day: string; source: string }>;
  followups: FollowupFact[];
  /** Algo se cortó por tamaño: se avisa. */
  truncated: boolean;
  /** Bloques que no se pudieron leer. */
  failed: string[];
  /** No hay área de Ventas en la agenda: el embudo lo dice. */
  noSalesArea: boolean;
  /** El área Ventas, para el link a la Agenda. */
  salesAreaId: string | null;
}

/** El período ya resuelto a días civiles. */
export interface GeneralPeriod {
  /** null = histórico. */
  fromDay: string | null;
  toDay: string;
  today: string;
  prevFromDay: string | null;
  prevToDay: string | null;
  /** Ventana de vencimientos (morosos, por cobrar, seguimientos «del período»). */
  dueFrom: string | null;
  dueTo: string;
  /** Para los links a otras pantallas. */
  fromIso: string | null;
  toIso: string;
  label: string;
  prevLabel: string | null;
}

/** Lo que necesitan los gráficos en el navegador (sin nombres de personas ni listas). */
export type ChartFacts = Pick<GeneralFacts, "bookings" | "sales" | "payments" | "contactDays" | "contactDaysFailed" | "sourceOf" | "memberName" | "methodName">;

export function chartFacts(f: GeneralFacts): ChartFacts {
  return {
    bookings: f.bookings,
    sales: f.sales,
    payments: f.payments,
    contactDays: f.contactDays,
    contactDaysFailed: f.contactDaysFailed,
    sourceOf: f.sourceOf,
    memberName: f.memberName,
    methodName: f.methodName,
  };
}
