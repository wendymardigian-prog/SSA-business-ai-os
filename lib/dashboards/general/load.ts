/**
 * Dashboard General: lee de la base lo que necesitan los números, los
 * gráficos y los paneles de detalle.
 *
 * Con el cliente del USUARIO: la RLS de cada tabla decide qué cuenta para
 * quien mira (un rol con alcance «lo asignado» ve su parte). Los contactos
 * nuevos los agrupa la base (`dashboard_general_contacts`, SECURITY INVOKER):
 * son la única tabla que puede tener miles de filas por período.
 *
 * Nunca lanza: un bloque que no se pudo leer queda en `failed` y la pantalla lo
 * dice en su tarjeta, sin tumbar el resto.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { startOfDay, endOfDay } from "@/lib/dates";
import { fetchAllPages } from "@/lib/shared/paginate";
import { toCents } from "@/lib/shared/money";
import { addMonths, addDays, monthStart, weekStart } from "./buckets";
import { firstTouchFromJson, sourceLabel } from "./definitions";
import type { BookingFact, ContactDayFact, FollowupFact, GeneralFacts, GeneralPeriod, PaymentFact, SaleFact } from "./types";

type Db = SupabaseClient<Database>;

const CHUNK = 150;
/** Lo que se lista en el panel de contactos nuevos. */
export const RECENT_CONTACTS = 100;

const civil = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return { y, m, d };
};
const dayStartIso = (day: string, tz: string) => {
  const { y, m, d } = civil(day);
  return startOfDay(y, m, d, tz).toISOString();
};
const dayEndIso = (day: string, tz: string) => {
  const { y, m, d } = civil(day);
  return endOfDay(y, m, d, tz).toISOString();
};
const dayOf = (iso: string, tz: string) => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  return parts;
};
const chunks = <T,>(list: T[]): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += CHUNK) out.push(list.slice(i, i + CHUNK));
  return out;
};

/** El primer día que hace falta leer: el período, el anterior y las ventanas de los gráficos. */
export function loadStart(period: GeneralPeriod): string | null {
  if (!period.fromDay) return null;
  const candidates = [period.fromDay, addMonths(monthStart(period.toDay), -5), addDays(weekStart(period.toDay), -7 * 12), addDays(period.toDay, -91)];
  if (period.prevFromDay) candidates.push(period.prevFromDay);
  return candidates.sort()[0];
}

interface Args {
  workspaceId: string;
  period: GeneralPeriod;
  tz: string;
  memberName: Record<string, string>;
  methodName: Record<string, string>;
}

export async function loadGeneralFacts(supabase: Db, args: Args): Promise<GeneralFacts> {
  const { workspaceId, period, tz } = args;
  const failed: string[] = [];
  let truncated = false;
  const fromDay = loadStart(period);
  const fromIso = fromDay ? dayStartIso(fromDay, tz) : null;
  const toIso = dayEndIso(period.toDay, tz);
  // Las ventas se leen hasta hoy: «ya compró» mira compras posteriores al período.
  const salesTo = period.today;

  // 1) Las áreas de la agenda que son Ventas (el área y sus tipos).
  let salesCategoryIds: string[] = [];
  let salesAreaId: string | null = null;
  {
    const { data, error } = await supabase.from("booking_categories").select("id, parent_id, system_key").eq("workspace_id", workspaceId);
    if (error) failed.push("agendas");
    const rows = (data ?? []) as Array<{ id: string; parent_id: string | null; system_key: string | null }>;
    const areas = rows.filter((r) => r.parent_id === null && r.system_key === "ventas").map((r) => r.id);
    salesAreaId = areas[0] ?? null;
    salesCategoryIds = rows.filter((r) => areas.includes(r.id) || (r.parent_id !== null && areas.includes(r.parent_id))).map((r) => r.id);
  }

  const [bookingsRes, salesRes, paidRes, openRes, contactsRes, recentRes, followRes] = await Promise.all([
    salesCategoryIds.length
      ? fetchAllPages<Record<string, unknown>>((a, b) => {
          let q = supabase.from("bookings").select("id, contact_id, start_at, status, status_group, host_user_id").eq("workspace_id", workspaceId).in("category_id", salesCategoryIds).lte("start_at", toIso);
          if (fromIso) q = q.gte("start_at", fromIso);
          return q.order("start_at", { ascending: true }).order("id", { ascending: true }).range(a, b) as unknown as PromiseLike<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>;
        })
      : Promise.resolve({ rows: [], truncated: false, error: null }),
    fetchAllPages<Record<string, unknown>>((a, b) => {
      let q = supabase
        .from("sales")
        .select("id, contact_id, sale_date, final_amount, status, financing_type, vendedor_id, product:product_snapshot->>product_name")
        .eq("workspace_id", workspaceId)
        .lte("sale_date", salesTo);
      if (fromDay) q = q.gte("sale_date", fromDay);
      return q.order("sale_date", { ascending: true }).order("id", { ascending: true }).range(a, b) as unknown as PromiseLike<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>;
    }),
    fetchAllPages<Record<string, unknown>>((a, b) => {
      let q = supabase
        .from("payments")
        .select("id, amount, status, due_date, paid_on, payment_method, sale_id, sales(contact_id, vendedor_id, financing_type)")
        .eq("workspace_id", workspaceId)
        .eq("status", "paid")
        .lte("paid_on", period.toDay);
      if (fromDay) q = q.gte("paid_on", fromDay);
      return q.order("paid_on", { ascending: true }).order("id", { ascending: true }).range(a, b) as unknown as PromiseLike<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>;
    }),
    fetchAllPages<Record<string, unknown>>((a, b) =>
      supabase
        .from("payments")
        .select("id, amount, status, due_date, paid_on, payment_method, sale_id, sales(contact_id, vendedor_id, financing_type)")
        .eq("workspace_id", workspaceId)
        .in("status", ["overdue", "scheduled"])
        .order("due_date", { ascending: true })
        .order("id", { ascending: true })
        .range(a, b) as unknown as PromiseLike<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>,
    ),
    (supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>)("dashboard_general_contacts", {
      p_workspace_id: workspaceId,
      p_from: fromIso,
      p_to: toIso,
      p_tz: tz,
      p_grain: "day",
    }),
    (() => {
      let q = supabase
        .from("contacts")
        .select("id, display_name, created_at, ft:attribution->first_touch")
        .eq("workspace_id", workspaceId)
        .is("deleted_at", null)
        .eq("is_anonymous", false)
        .lte("created_at", toIso);
      if (period.fromDay) q = q.gte("created_at", dayStartIso(period.fromDay, tz));
      return q.order("created_at", { ascending: false }).limit(RECENT_CONTACTS) as unknown as PromiseLike<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>;
    })(),
    fetchAllPages<Record<string, unknown>>(
      (a, b) =>
        supabase
          .from("contacts")
          .select("id, display_name, next_followup_date, vendedor_id")
          .eq("workspace_id", workspaceId)
          .is("deleted_at", null)
          .not("next_followup_date", "is", null)
          .lte("next_followup_date", dayEndIso(period.dueTo, tz))
          .order("next_followup_date", { ascending: true })
          .order("id", { ascending: true })
          .range(a, b) as unknown as PromiseLike<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>,
      { maxRows: 5000 },
    ),
  ]);

  const note = (key: string, res: { error: string | null; truncated?: boolean } | { error: { message: string } | null }) => {
    const err = (res as { error: unknown }).error;
    if (err) {
      failed.push(key);
      console.error(`[dashboard-general] no pude leer ${key}:`, typeof err === "string" ? err : (err as { message?: string }).message);
    }
    if ((res as { truncated?: boolean }).truncated) truncated = true;
  };
  note("agendas", bookingsRes);
  note("ventas", salesRes);
  note("cobros", paidRes);
  note("cobranza", openRes);
  note("seguimientos", followRes);

  const str = (v: unknown) => (typeof v === "string" && v ? v : null);

  const bookings: BookingFact[] = bookingsRes.rows.map((r) => ({
    id: String(r.id),
    contactId: str(r.contact_id),
    day: dayOf(String(r.start_at), tz),
    at: String(r.start_at),
    status: String(r.status),
    statusGroup: String(r.status_group ?? ""),
    hostId: str(r.host_user_id),
  }));

  const sales: SaleFact[] = salesRes.rows.map((r) => ({
    id: String(r.id),
    contactId: str(r.contact_id),
    day: String(r.sale_date),
    amountCents: toCents(r.final_amount),
    status: String(r.status),
    financing: str(r.financing_type),
    vendedorId: str(r.vendedor_id),
    product: str(r.product),
  }));

  const toPayment = (r: Record<string, unknown>): PaymentFact => {
    const sale = (Array.isArray(r.sales) ? r.sales[0] : r.sales) as { contact_id?: string | null; vendedor_id?: string | null; financing_type?: string | null } | null;
    return {
      id: String(r.id),
      saleId: str(r.sale_id),
      contactId: sale?.contact_id ?? null,
      amountCents: toCents(r.amount),
      status: String(r.status),
      dueDate: str(r.due_date),
      paidOn: str(r.paid_on),
      method: str(r.payment_method),
      financing: sale?.financing_type ?? null,
      vendedorId: sale?.vendedor_id ?? null,
    };
  };
  const seen = new Set<string>();
  const payments: PaymentFact[] = [];
  for (const r of [...paidRes.rows, ...openRes.rows]) {
    const id = String(r.id);
    if (seen.has(id)) continue;
    seen.add(id);
    payments.push(toPayment(r));
  }

  let contactDays: ContactDayFact[] = [];
  let contactDaysFailed = false;
  if (contactsRes.error || !Array.isArray(contactsRes.data)) {
    contactDaysFailed = true;
    failed.push("contactos");
    console.error("[dashboard-general] no pude contar los contactos:", contactsRes.error?.message ?? "sin datos");
  } else {
    const merged = new Map<string, ContactDayFact>();
    for (const raw of contactsRes.data as Array<Record<string, unknown>>) {
      const source = sourceLabel({
        source: str(raw.source),
        medium: str(raw.medium),
        origin: str(raw.origin),
        hasAd: raw.has_ad === true,
        hasContent: raw.has_content === true,
      });
      const day = String(raw.bucket);
      const key = `${day}|${source}`;
      const cur = merged.get(key) ?? { day, source, count: 0 };
      cur.count += Number(raw.contacts) || 0;
      merged.set(key, cur);
    }
    contactDays = [...merged.values()];
  }

  // Nombre y primera fuente de cada contacto que aparece en una reunión, venta o pago.
  const ids = [...new Set([...bookings.map((b) => b.contactId), ...sales.map((s) => s.contactId), ...payments.map((p) => p.contactId)].filter((x): x is string => !!x))];
  const sourceOf: Record<string, string> = {};
  const nameOf: Record<string, string> = {};
  const infoResults = await Promise.all(
    chunks(ids).map((chunk) => supabase.from("contacts").select("id, display_name, ft:attribution->first_touch").in("id", chunk) as unknown as PromiseLike<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>),
  );
  for (const res of infoResults) {
    if (res.error) {
      console.error("[dashboard-general] no pude leer los nombres:", res.error.message);
      continue;
    }
    for (const r of res.data ?? []) {
      const id = String(r.id);
      sourceOf[id] = sourceLabel(firstTouchFromJson(r.ft));
      nameOf[id] = str(r.display_name) ?? "Sin nombre";
    }
  }

  // Las ventas del período cuyo contacto tuvo una reunión de ventas ANTES del período.
  let bookedBefore: string[] = [];
  if (period.fromDay && salesCategoryIds.length) {
    const periodFrom = dayStartIso(period.fromDay, tz);
    const candidates = [...new Set(sales.filter((s) => s.day >= (period.fromDay as string) && s.day <= period.toDay && s.contactId).map((s) => s.contactId as string))];
    const found = new Set<string>();
    const res = await Promise.all(
      chunks(candidates).map(
        (chunk) =>
          supabase.from("bookings").select("contact_id").eq("workspace_id", workspaceId).in("category_id", salesCategoryIds).in("contact_id", chunk).lt("start_at", periodFrom).limit(5000) as unknown as PromiseLike<{
            data: Array<{ contact_id: string | null }> | null;
            error: { message: string } | null;
          }>,
      ),
    );
    for (const r of res) for (const row of r.data ?? []) if (row.contact_id) found.add(row.contact_id);
    bookedBefore = [...found];
  }

  const recentContacts = recentRes.error
    ? []
    : (recentRes.data ?? []).map((r) => ({
        id: String(r.id),
        name: str(r.display_name) ?? "Sin nombre",
        day: dayOf(String(r.created_at), tz),
        source: sourceLabel(firstTouchFromJson(r.ft)),
      }));

  const followups: FollowupFact[] = followRes.rows.map((r) => ({
    id: String(r.id),
    name: str(r.display_name) ?? "Sin nombre",
    day: dayOf(String(r.next_followup_date), tz),
    vendedorId: str(r.vendedor_id),
  }));

  return {
    bookings,
    sales,
    payments,
    contactDays,
    contactDaysFailed,
    sourceOf,
    nameOf,
    bookedBefore,
    memberName: args.memberName,
    methodName: args.methodName,
    recentContacts,
    followups,
    truncated,
    failed: [...new Set(failed)],
    noSalesArea: salesCategoryIds.length === 0,
    salesAreaId,
  };
}
