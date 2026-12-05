// @plantilla-quitar(servicios)
/**
 * Lee de la base el servicio de un cliente y arma sus variables (`{{service.*}}`, `lib/services/automation.ts`). SOLO
 * servidor: lo llaman el motor de automatizaciones, las secuencias, los broadcasts y los contratos con el cliente de
 * servicio, y SIEMPRE filtrando por el workspace de quien manda el mensaje.
 *
 * Qué servicio:
 * - el pedido por id (el del evento de un flujo de Servicios, o el de la sesión al retomar después de «Esperar»);
 * - si no, el de la venta (`services.sale_id`, el vivo más reciente);
 * - si no, el vigente de la persona (`pickCurrentService`).
 *
 * Nunca lanza: ante cualquier error (también una instalación sin el módulo, como la plantilla) devuelve null y el
 * mensaje sale igual, con la variable vacía o su respaldo. Los logs no llevan datos de la persona.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { loadCatalogDescriptions, NO_DESCRIPTIONS, type CatalogDescriptions } from "@/lib/catalog/descriptions";
import { svcSchema } from "./db";
import { serviceFlowVariables, type ServiceForVariables } from "./automation";
import { pickCurrentService, todayIn } from "./variables";

type Db = SupabaseClient<any, any, any>;

const SERVICE_COLUMNS = "id, contact_id, status, product_snapshot, product_id, product_variant_id, starts_on, ends_on, light, sale_id, owner_user_id, created_at";
const CANDIDATE_STATUSES = ["active", "paused", "pending_confirmation", "completed"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ServiceRow {
  id: string;
  contact_id: string;
  status: string;
  product_snapshot: ServiceForVariables["product_snapshot"];
  product_id: string | null;
  product_variant_id: string | null;
  starts_on: string | null;
  ends_on: string | null;
  light: string | null;
  sale_id: string | null;
  owner_user_id: string | null;
  created_at: string | null;
}

/** Lo que hace falta además del servicio: lo comparten el de uno y el de varios. */
interface Extras {
  phases: Map<string, string>;
  owners: Map<string, string>;
  descriptions: Map<string, CatalogDescriptions>;
  today: string;
}

const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
/** Un id que pasa quien llama (el de un evento, una venta, un contacto): cualquier texto no vacío; la base decide. */
const isId = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

/** El servicio a usar, según lo que se sabe. null si no hay ninguno (o la base no contesta). */
export async function findServiceRow(
  db: Db,
  workspaceId: string,
  ref: { serviceId?: string | null; saleId?: string | null; contactId?: string | null },
): Promise<ServiceRow | null> {
  try {
    if (isId(ref.serviceId)) {
      const { data, error } = await svcSchema(db).from("services").select(SERVICE_COLUMNS).eq("workspace_id", workspaceId).eq("id", ref.serviceId).maybeSingle();
      if (error) return null;
      if (data) return data as ServiceRow;
    }
    if (isId(ref.saleId)) {
      const { data, error } = await svcSchema(db)
        .from("services")
        .select(SERVICE_COLUMNS)
        .eq("workspace_id", workspaceId)
        .eq("sale_id", ref.saleId)
        .neq("status", "cancelled")
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) return null;
      const row = (Array.isArray(data) ? data[0] : null) as ServiceRow | undefined;
      if (row) return row;
    }
    if (isId(ref.contactId)) {
      const rows = await contactServices(db, workspaceId, [ref.contactId]);
      return rows ? pickCurrentService(rows) : null;
    }
    return null;
  } catch (error) {
    console.error("[servicios] no pude leer el servicio para las variables:", error instanceof Error ? error.message : "error");
    return null;
  }
}

async function contactServices(db: Db, workspaceId: string, contactIds: string[]): Promise<ServiceRow[] | null> {
  const { data, error } = await svcSchema(db)
    .from("services")
    .select(SERVICE_COLUMNS)
    .eq("workspace_id", workspaceId)
    .in("contact_id", contactIds)
    .in("status", CANDIDATE_STATUSES)
    .order("created_at", { ascending: false })
    .limit(Math.max(50, contactIds.length * 10));
  if (error) {
    console.error("[servicios] no pude listar los servicios para las variables:", error.message);
    return null;
  }
  return (data ?? []) as ServiceRow[];
}

/** Fase en curso, responsable, descripciones y el día de hoy del negocio, para varios servicios a la vez. */
async function loadExtras(db: Db, workspaceId: string, rows: ServiceRow[]): Promise<Extras> {
  const ids = rows.map((r) => r.id);
  const ownerIds = [...new Set(rows.map((r) => r.owner_user_id).filter((v): v is string => !!v))];
  const variantIds = [...new Set(rows.map((r) => r.product_variant_id).filter((v): v is string => !!v))];

  const [phases, owners, descriptions, today] = await Promise.all([
    (async () => {
      const map = new Map<string, string>();
      try {
        const { data } = await svcSchema(db).from("service_phases").select("service_id, name").in("service_id", ids).eq("status", "in_progress");
        for (const p of (data ?? []) as Array<{ service_id: string; name: string | null }>) if (p.name) map.set(p.service_id, p.name);
      } catch (error) {
        console.error("[servicios] no pude leer la fase en curso:", error instanceof Error ? error.message : "error");
      }
      return map;
    })(),
    (async () => {
      const map = new Map<string, string>();
      if (ownerIds.length === 0) return map;
      try {
        const { data, error } = await db.rpc("workspace_member_profiles", { p_workspace_id: workspaceId });
        if (error) throw new Error(error.message);
        for (const p of (data ?? []) as Array<{ user_id: string; full_name: string | null; meta_name: string | null }>) {
          const name = (p.full_name || p.meta_name || "").trim();
          if (name && ownerIds.includes(p.user_id)) map.set(p.user_id, name);
        }
      } catch (error) {
        console.error("[servicios] no pude leer el responsable:", error instanceof Error ? error.message : "error");
      }
      return map;
    })(),
    (async () => {
      const map = new Map<string, CatalogDescriptions>();
      await Promise.all(variantIds.map(async (id) => map.set(id, await loadCatalogDescriptions(db as never, workspaceId, id))));
      return map;
    })(),
    (async () => {
      try {
        const { data } = await db.from("workspaces").select("timezone").eq("id", workspaceId).maybeSingle();
        return todayIn((data as { timezone?: string | null } | null)?.timezone ?? null);
      } catch {
        return todayIn(null);
      }
    })(),
  ]);
  return { phases, owners, descriptions, today };
}

function variablesFor(row: ServiceRow, extras: Extras): Record<string, unknown> {
  return serviceFlowVariables(
    {
      ...row,
      phase_name: extras.phases.get(row.id) ?? null,
      owner_name: row.owner_user_id ? extras.owners.get(row.owner_user_id) ?? null : null,
      descriptions: row.product_variant_id ? extras.descriptions.get(row.product_variant_id) ?? NO_DESCRIPTIONS : NO_DESCRIPTIONS,
      today: extras.today,
    },
    row.sale_id,
  );
}

/**
 * Las variables de UN servicio: las planas (`"service.start"`) y el objeto anidado (`service: {...}`), más `sale.id` si
 * el servicio nació de una venta. null si no hay servicio.
 */
export async function loadServiceVariables(
  db: Db,
  input: { workspaceId: string; contactId?: string | null; serviceId?: string | null; saleId?: string | null },
): Promise<Record<string, unknown> | null> {
  try {
    const row = await findServiceRow(db, input.workspaceId, input);
    if (!row) return null;
    return variablesFor(row, await loadExtras(db, input.workspaceId, [row]));
  } catch (error) {
    console.error("[servicios] no pude armar las variables del servicio:", error instanceof Error ? error.message : "error");
    return null;
  }
}

/** Lo mismo para varios contactos a la vez (broadcasts): contacto → variables de su servicio vigente. */
export async function loadServiceVariablesForContacts(db: Db, workspaceId: string, contactIds: readonly string[]): Promise<Map<string, Record<string, unknown>>> {
  const out = new Map<string, Record<string, unknown>>();
  const ids = [...new Set(contactIds.filter(isId))];
  if (ids.length === 0) return out;
  try {
    const all = await contactServices(db, workspaceId, ids);
    if (!all || all.length === 0) return out;
    const byContact = new Map<string, ServiceRow[]>();
    for (const row of all) byContact.set(row.contact_id, [...(byContact.get(row.contact_id) ?? []), row]);
    const picked = [...byContact.values()].map((rows) => pickCurrentService(rows)).filter((r): r is ServiceRow => !!r);
    if (picked.length === 0) return out;
    const extras = await loadExtras(db, workspaceId, picked);
    for (const row of picked) out.set(row.contact_id, variablesFor(row, extras));
  } catch (error) {
    console.error("[servicios] no pude armar las variables de los servicios:", error instanceof Error ? error.message : "error");
  }
  return out;
}

/**
 * Suma las variables del servicio a las de un flujo. Al arrancar (`existing-wins`) gana lo que ya trajo el disparador
 * (un flujo de Servicios llega con las de SU servicio); al retomar (`fresh-wins`) se recargan las del MISMO servicio.
 */
export function mergeServiceVariables(
  variables: Record<string, unknown>,
  loaded: Record<string, unknown>,
  mode: "existing-wins" | "fresh-wins",
  options: { withIds?: boolean } = {},
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...variables };
  const source = options.withIds === false ? withoutIds(loaded) : loaded;
  for (const [key, value] of Object.entries(source)) {
    if (key === "service" || key === "sale") {
      const prev = (variables[key] && typeof variables[key] === "object" ? variables[key] : {}) as Record<string, unknown>;
      const fresh = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
      next[key] = mode === "fresh-wins" ? { ...prev, ...fresh } : { ...fresh, ...prev };
      continue;
    }
    if (mode === "fresh-wins" || variables[key] === undefined) next[key] = value;
  }
  return next;
}

/**
 * Sin `service.id` ni `sale`: los datos para leer, sin los ids. Un flujo que NO nombró un servicio (el vigente se buscó
 * por la persona) no tiene que empezar a firmar sus `{{form_link.*}}` con un servicio o una venta que nadie eligió.
 */
export function withoutIds(loaded: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(loaded)) {
    if (key === "sale" || key === "service.id") continue;
    if (key === "service" && value && typeof value === "object") {
      const { id: _id, ...rest } = value as Record<string, unknown>;
      out.service = rest;
      continue;
    }
    out[key] = value;
  }
  return out;
}

/**
 * Una pista de qué servicio leer, sin que el flujo lo «nombre»: la venta o el servicio del link firmado con que se
 * respondió un formulario o un contrato (`registry/form-triggers.ts`). No suma ids a las variables.
 */
export const SERVICE_HINT_KEY = "__service_hint";

/**
 * El servicio que ya nombra el flujo (`service.id` anidado o plano) y la venta (`sale.id`), para volver a leerlo.
 * `named` dice si el flujo lo nombró (sus ids se pueden sumar) o si solo vino como pista.
 */
export function serviceRefFromVariables(variables: Record<string, unknown>): { serviceId: string | null; saleId: string | null; named: boolean } {
  const nested = (v: unknown, key: string) => (v && typeof v === "object" ? (v as Record<string, unknown>)[key] : undefined);
  const serviceId = nested(variables.service, "id") ?? variables["service.id"];
  const saleId = nested(variables.sale, "id") ?? variables["sale.id"];
  const hint = variables[SERVICE_HINT_KEY];
  const hintService = nested(hint, "serviceId");
  const hintSale = nested(hint, "saleId");
  return {
    serviceId: isUuid(serviceId) ? serviceId : isUuid(hintService) ? hintService : null,
    saleId: isUuid(saleId) ? saleId : isUuid(hintSale) ? hintSale : null,
    named: isUuid(serviceId),
  };
}
